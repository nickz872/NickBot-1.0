import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { consumeDailyQuota as checkAndConsumeQuota, getUserProfile } from "@/lib/backend/entitlements";
import { assertProviderConfigured, generateReply, type HistoryTurn } from "@/lib/ai/provider";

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
  const quotaPayload = { tier: quota.tier, remaining: quota.remaining, reset_at: resetAt };

  try {
    let history: HistoryTurn[] = validHistory(payload.history) ? payload.history : [];
    if (quota.tier === "pro") {
      // Never trust a client-supplied Pro history or read another user's session.
      const { data, error } = await supabase.from("messages")
        .select("role,content").eq("user_id", user.id).eq("session_id", sessionId)
        .order("created_at", { ascending: false }).limit(MAX_HISTORY_TURNS);
      if (error) return json({ error: "history_unavailable", message: "Unable to load your conversation.", quota: quotaPayload }, 503);
      history = (data ?? []).reverse().flatMap((row) =>
        (row.role === "user" || row.role === "assistant") && typeof row.content === "string"
          ? [{ role: row.role as HistoryTurn["role"], content: row.content.slice(0, MAX_MESSAGE_LENGTH) }]
          : []);
    }

    const result = await generateReply({ message, maxTokens: quota.max_tokens, history });

    if (quota.tier === "pro") {
      const now = Date.now();
      // One multi-row INSERT is atomic. RLS and the existing Pro trigger remain
      // in effect because the request uses the authenticated user's client.
      // Input usage is not per-message in Anthropic; store 0 for the user turn.
      const { error } = await supabase.from("messages").insert([
        { user_id: user.id, session_id: sessionId, role: "user", content: message, tokens_used: 0, created_at: new Date(now - 1).toISOString() },
        { user_id: user.id, session_id: sessionId, role: "assistant", content: result.reply, tokens_used: result.tokensUsed, created_at: new Date(now).toISOString() },
      ]);
      if (error) return json({ error: "persistence_failed", message: "Unable to save your Pro conversation.", quota: quotaPayload }, 503);
    }

    return json({
      model: "nickbot-1.0-seed",
      reply: result.reply,
      state: "complete",
      latency_ms: result.latencyMs,
      session_id: sessionId,
      quota: quotaPayload,
    });
  } catch {
    // Never leak provider errors, credentials or message content to logs/clients.
    // Quota was already atomically consumed; do not undo it with a non-atomic refund.
    return json({ error: "generation_failed", message: "NickBot could not generate a reply. Please try again.", quota: quotaPayload }, 502);
  }
}
