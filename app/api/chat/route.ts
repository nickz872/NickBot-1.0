import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { consumeDailyQuota as checkAndConsumeQuota, getUserProfile } from "@/lib/backend/entitlements";
import { assertProviderConfigured, streamReply, type HistoryTurn } from "@/lib/ai/provider";
import { createAdminClient } from "@/lib/supabase/admin";

import { encodeSSE } from "@/lib/streaming/sse";
import type { ChatEvent, ChatQuota } from "@/lib/streaming/chat";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY_TURNS = 12;
const MAX_BODY_BYTES = 128000;

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function validHistory(value: unknown): value is HistoryTurn[] {
  return Array.isArray(value) && value.length <= MAX_HISTORY_TURNS && value.every((turn: unknown) => {
    if (!turn || typeof turn !== "object") return false;
    const item = turn as Record<string, unknown>;
    return (item.role === "user" || item.role === "assistant") &&
      typeof item.content === "string" && !!item.content.trim() && item.content.length <= MAX_MESSAGE_LENGTH;
  });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient().catch(() => null);
  if (!supabase) return json({ error: "unauthorized" }, 401);
  const auth = await supabase.auth.getUser().catch(() => null);
  const user = auth?.data.user;
  if (!auth || auth.error || !user || user.is_anonymous) return json({ error: "unauthorized" }, 401);

  // Reject a browser cross-origin POST even if an attacker can induce a request.
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return json({ error: "forbidden" }, 403);

  if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) {
    return json({ error: "invalid_request", message: "Request is too large." }, 413);
  }

  let payload: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
      return json({ error: "invalid_request", message: "Request is too large." }, 413);
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid");
    payload = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "invalid_request", message: "A JSON request body is required." }, 400);
  }

  const message = typeof payload.message === "string" ? payload.message.trim() : "";
  if (!message || message.length > MAX_MESSAGE_LENGTH) {
    return json({ error: "invalid_request", message: "Enter a message of 1–4,000 characters." }, 400);
  }
  const sessionId = payload.session_id === undefined
    ? crypto.randomUUID()
    : typeof payload.session_id === "string" ? payload.session_id.trim() : "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(sessionId)) {
    return json({ error: "invalid_request", message: "Invalid session ID." }, 400);
  }
  if (payload.history !== undefined && !validHistory(payload.history)) {
    return json({ error: "invalid_request", message: "Invalid conversation history." }, 400);
  }

  try {
    assertProviderConfigured();
  } catch {
    return json({ error: "ai_not_configured", message: "The AI provider is not configured yet." }, 503);
  }

  // Confirm the profile using the existing identity-checking backend helper.
  const profile = await getUserProfile(user.id);
  if (!profile.ok) {
    if (profile.reason === "unauthenticated") return json({ error: "unauthorized" }, 401);
    if (profile.reason === "forbidden") return json({ error: "forbidden" }, 403);
    return json({ error: "quota_unavailable", message: "Your NickBot profile or quota service is unavailable." }, 503);
  }

  // The existing RPC is tier-based. Reject inactive Pro records rather than
  // granting the unlimited allowance when the subscription is not active.
  if (profile.data.tier === "pro" && !["active", "trialing"].includes(profile.data.subscription_status)) {
    return json({ error: "subscription_inactive", message: "Your Pro subscription is inactive." }, 403);
  }

  if (request.signal.aborted) return json({ error: "aborted" }, 499);
  // Only this POST consumes quota, exactly once. The streaming body never calls the RPC.
  const decision = await checkAndConsumeQuota(user.id);
  if (!decision.ok) {
    if (decision.reason === "unauthenticated") return json({ error: "unauthorized" }, 401);
    if (decision.reason === "forbidden") return json({ error: "forbidden" }, 403);
    return json({ error: "quota_unavailable", message: "Unable to check your daily quota." }, 503);
  }
  const quota = decision.data;
  if (!quota.allowed) {
    return json({ error: "limit_reached", message: "Daily free limit reached.", reset_at: quota.reset_at }, 429);
  }

  const maxTokens = quota.max_tokens;

  // RPC returns reset time for denied requests only. Re-read the reset time
  // for successful Free calls; never guess whether the window just reset.
  let resetAt: string | null = null;
  if (quota.tier === "free") {
    try {
      const refreshed = await supabase.from("profiles").select("quota_reset_at").eq("id", user.id).maybeSingle();
      if (!refreshed.error && typeof refreshed.data?.quota_reset_at === "string") {
        resetAt = refreshed.data.quota_reset_at;
      }
    } catch {
      // Quota is already authoritative; an unavailable reset timestamp is null.
    }
  }
  const quotaPayload: ChatQuota = { tier: quota.tier, remaining: quota.remaining, reset_at: resetAt };

  // The client uses a single fetch (not EventSource), so a disconnected stream
  // cannot automatically reconnect/replay this quota-consuming POST.
  const downstream = new AbortController();
  const signal = AbortSignal.any([request.signal, downstream.signal]);
  if (signal.aborted) return json({ error: "aborted", quota: quotaPayload }, 499);

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: ChatEvent) => {
        if (!signal.aborted) controller.enqueue(encodeSSE(event.type, event));
      };

      async function run() {
        try {
          // Send authoritative quota before any provider call or history read.
          send({ type: "quota", quota: quotaPayload, session_id: sessionId, model: "nickbot-1.0-seed" });
          if (signal.aborted) return;

          let history: HistoryTurn[] = validHistory(payload.history) ? payload.history : [];
          if (quota.tier === "pro") {
            // Preserve the existing RLS-scoped Pro history and never trust client history.
            const { data, error } = await supabase!.from("messages")
              .select("role,content").eq("user_id", user!.id).eq("session_id", sessionId)
              .order("created_at", { ascending: false }).limit(MAX_HISTORY_TURNS);
            if (signal.aborted) return;
            if (error) {
              send({ type: "error", error: "history_unavailable", message: "Unable to load your conversation." });
              return;
            }
            history = (data ?? []).reverse().flatMap((row) =>
              (row.role === "user" || row.role === "assistant") && typeof row.content === "string"
                ? [{ role: row.role as HistoryTurn["role"], content: row.content.slice(0, MAX_MESSAGE_LENGTH) }]
                : []);
          }

          const result = await streamReply({ message, maxTokens, history }, signal,
            (text) => send({ type: "delta", text }));
          if (signal.aborted) return;

          if (quota.tier === "pro") {
            // Persist only a successfully completed generation, as one atomic
            // multi-row insert through the trusted server client. Authenticated
            // clients have read-only access to messages, so they cannot forge AI history.
            // Interrupted partial text stays in the client's UI.
            const now = Date.now();
            const admin = createAdminClient();
            if (!admin) {
              send({ type: "error", error: "persistence_unavailable", message: "Unable to save your Pro conversation." });
              return;
            }
            const { error } = await admin.from("messages").insert([
              { user_id: user!.id, session_id: sessionId, role: "user", content: message, tokens_used: 0, created_at: new Date(now - 1).toISOString() },
              { user_id: user!.id, session_id: sessionId, role: "assistant", content: result.reply, tokens_used: result.tokensUsed, created_at: new Date(now).toISOString() },
            ]);
            if (error) {
              send({ type: "error", error: "persistence_failed", message: "Unable to save your Pro conversation." });
              return;
            }
          }
          send({ type: "complete", state: "complete", latency_ms: result.latencyMs });
        } catch {
          // Never publish raw provider/DB errors, message content, or credentials.
          // The single consumed quota is not refunded non-atomically or re-consumed.
          if (!signal.aborted) {
            send({ type: "error", error: "generation_failed", message: "NickBot could not finish the reply. Please try again." });
          }
        } finally {
          // On downstream cancellation, the controller has already been closed.
          // A request abort can also precede body cancellation.
          try { controller.close(); } catch { /* closed by the consumer */ }
        }
      }

      void run();
    },
    cancel() {
      downstream.abort();
    },
  });

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
