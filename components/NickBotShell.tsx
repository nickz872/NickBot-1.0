"use client";

import { useEffect, useRef, useState } from "react";
import { Header } from "./Header";
import { ChatStream } from "./ChatStream";
import { InputDock } from "./InputDock";
import { UpgradeModal } from "./UpgradeModal";
import { createClient } from "@/lib/supabase/client";
import { parseChatEvent, isChatQuota, type ChatQuota } from "@/lib/streaming/chat";
import { readSSE } from "@/lib/streaming/sse";
import type { ChatMessage, OrbState, Tier } from "./types";

const SAMPLE_MESSAGES: ChatMessage[] = [
  { id: 1, role: "user", text: "Hey NickBot, what can you help me with?" },
  { id: 2, role: "nickbot", text: "Hey. I can help you think clearly, explore ideas and turn questions into actionable next steps. What are we working on today?" },
];

interface NickBotShellProps {
  tier: Tier;
  dailyMessagesUsed: number | null;
  profileNotice: string | null;
}

interface HistoryTurn { role: "user" | "assistant"; content: string }
interface ChatError {
  error?: string;
  message?: string;
  reset_at?: unknown;
  quota?: unknown;
}
interface ActiveRequest {
  controller: AbortController;
  replyId: number;
  text: string;
  quotaReceived: boolean;
  version: number;
}

export function NickBotShell({ tier: initialTier, dailyMessagesUsed: initialUsed, profileNotice }: NickBotShellProps) {
  const [tier, setTier] = useState(initialTier);
  const [dailyMessagesUsed, setDailyMessagesUsed] = useState(initialUsed);
  const [messages, setMessages] = useState<ChatMessage[]>(SAMPLE_MESSAGES);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const active = useRef<ActiveRequest | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const version = useRef(0);
  const nextId = useRef(3);
  const session = useRef<string | null>(null);
  const history = useRef<HistoryTurn[]>([]);

  useEffect(() => () => {
    version.current++;
    const request = active.current;
    active.current = null;
    request?.controller.abort();
    if (settleTimer.current) clearTimeout(settleTimer.current);
  }, []);

  function updateQuota(quota: ChatQuota) {
    setTier(quota.tier);
    setDailyMessagesUsed(quota.tier === "free" ? 15 - quota.remaining : null);
  }

  // An abort/network failure before the quota frame leaves the outcome unknown.
  // Never guess a decrement or replay the POST; re-read the user's RLS profile.
  function reconcileQuota(request: ActiveRequest) {
    if (request.quotaReceived || version.current !== request.version) return;
    setDailyMessagesUsed(null);
    const refresh = async () => {
      if (version.current !== request.version) return;
      try {
        const supabase = createClient();
        if (!supabase) return;
        const { data: auth, error: authError } = await supabase.auth.getUser();
        if (authError || !auth.user || auth.user.is_anonymous) return;
        const { data, error } = await supabase.from("profiles")
          .select("tier,subscription_status,daily_messages_used")
          .eq("id", auth.user.id).maybeSingle();
        if (version.current !== request.version || error || !data ||
            typeof data.daily_messages_used !== "number") return;
        const pro = data.tier === "pro" && ["active", "trialing"].includes(data.subscription_status);
        setTier(pro ? "pro" : "free");
        setDailyMessagesUsed(pro ? null : Math.max(0, data.daily_messages_used));
      } catch { /* Leave unknown rather than inventing a remaining count. */ }
    };
    // A second read allows a quota RPC already in flight to finish. Both reads
    // are read-only and version-guarded so they cannot overwrite a newer reply.
    void refresh();
    setTimeout(() => { void refresh(); }, 1200);
  }

  function updateReply(request: ActiveRequest, status?: string) {
    setMessages(previous => previous.map(item => item.id === request.replyId
      ? { ...item, text: request.text, status } : item));
  }

  function settle(request: ActiveRequest, state: "idle" | "stopped" | "error") {
    if (active.current !== request) return;
    active.current = null;
    setOrbState(state);
    if (settleTimer.current) clearTimeout(settleTimer.current);
    if (state !== "idle") {
      settleTimer.current = setTimeout(() => {
        if (version.current === request.version && !active.current) setOrbState("idle");
      }, 450);
    }
  }

  function stopGeneration() {
    const request = active.current;
    if (!request) return;
    request.controller.abort();
    updateReply(request, "Generation stopped");
    settle(request, "stopped");
    reconcileQuota(request);
  }

  async function runRequest(request: ActiveRequest, message: string) {
    const current = () => active.current === request && !request.controller.signal.aborted;
    const fail = (message: string, reconcile = false) => {
      if (!current()) return;
      updateReply(request, message);
      settle(request, "error");
      if (reconcile) reconcileQuota(request);
    };

    try {
      if (!session.current) session.current = crypto.randomUUID();
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        credentials: "same-origin",
        cache: "no-store",
        signal: request.controller.signal,
        body: JSON.stringify({ message, session_id: session.current, history: history.current.slice(-12) }),
      });
      if (!current()) return;
      if (!response.ok) {
        const data: ChatError = await response.json().catch(() => ({}));
        if (!current()) return;
        if (response.status === 401) {
          settle(request, "idle");
          window.location.replace("/login");
          return;
        }
        if (isChatQuota(data.quota)) {
          request.quotaReceived = true;
          updateQuota(data.quota);
        }
        if (response.status === 429 && data.error === "limit_reached") {
          request.quotaReceived = true;
          setTier("free");
          setDailyMessagesUsed(15);
          const reset = typeof data.reset_at === "string" ? new Date(data.reset_at) : null;
          const resetNote = reset && Number.isFinite(reset.getTime()) ? ` Resets ${reset.toLocaleString()}.` : "";
          setNotice("Daily free limit reached." + resetNote);
          fail("Daily free limit reached." + resetNote);
        } else {
          fail(typeof data.message === "string" ? data.message : "NickBot could not respond. Please try again.",
            response.status >= 500 && !request.quotaReceived);
        }
        return;
      }

      if (!response.body || !response.headers.get("content-type")?.includes("text/event-stream")) {
        fail("Unable to start the response. Please try again.", true);
        return;
      }

      for await (const frame of readSSE(response.body, request.controller.signal)) {
        if (!current()) return;
        const event = parseChatEvent(frame.event, frame.data);
        if (event.type === "quota") {
          if (!request.quotaReceived) {
            request.quotaReceived = true;
            updateQuota(event.quota);
          }
        } else if (!request.quotaReceived) {
          throw new Error("Missing initial quota");
        } else if (event.type === "delta") {
          if (!event.text) continue;
          if (!request.text) setOrbState("responding");
          request.text += event.text;
          updateReply(request);
        } else if (event.type === "complete") {
          if (!request.text.trim()) throw new Error("Missing response");
          history.current = [...history.current,
            { role: "user" as const, content: message },
            { role: "assistant" as const, content: request.text.slice(0, 4000) },
          ].slice(-12);
          updateReply(request);
          settle(request, "idle");
          return;
        } else if (event.type === "error") {
          const status = request.text
            ? event.error === "persistence_failed" ? event.message : "Connection interrupted"
            : event.message;
          fail(status);
          return;
        }
      }
      if (current()) fail(request.text ? "Connection interrupted" : "Unable to receive a reply. Please try again.", true);
    } catch {
      // A Stop action settles synchronously. Stale readers cannot affect any new turn.
      if (current()) fail(request.text ? "Connection interrupted" : "Unable to connect to NickBot. Please try again.", true);
    }
  }

  function sendMessage(message: string): boolean {
    if (active.current || signingOut) return false;
    if (settleTimer.current) clearTimeout(settleTimer.current);
    const id = nextId.current++;
    const request: ActiveRequest = {
      controller: new AbortController(),
      replyId: nextId.current++,
      text: "",
      quotaReceived: false,
      version: ++version.current,
    };
    active.current = request;
    setOrbState("thinking");
    setNotice(null);
    setMessages(previous => [...previous, { id, role: "user", text: message },
      { id: request.replyId, role: "nickbot", text: "" }]);
    void runRequest(request, message);
    return true;
  }

  function previewUpgrade() {
    setUpgradeOpen(false);
    setNotice("Billing connects in later milestone. No payment was initiated.");
  }

  async function signOut() {
    if (signingOut) return;
    stopGeneration();
    version.current++;
    if (settleTimer.current) clearTimeout(settleTimer.current);
    setOrbState("idle");
    setSigningOut(true);
    setNotice(null);
    try {
      const supabase = createClient();
      if (!supabase) { setNotice("Supabase is not configured."); return; }
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) { setNotice("Sign-out failed. Please try again."); return; }
      window.location.replace("/login");
    } catch {
      setNotice("Sign-out failed. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  const generating = orbState === "thinking" || orbState === "responding";
  return (
    <div className="nb-app bg-nb-canvas text-nb-primary font-sans" data-tier={tier}>
      <Header tier={tier} onUpgrade={() => setUpgradeOpen(true)} onSignOut={signOut} signingOut={signingOut} />
      <ChatStream tier={tier} messages={messages} state={orbState} />
      <InputDock tier={tier} dailyMessagesUsed={dailyMessagesUsed} onSend={sendMessage}
        onStop={stopGeneration} generating={generating} disabled={signingOut}
        notice={[profileNotice, notice].filter(Boolean).join(" ") || null} />
      <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} onPreviewUpgrade={previewUpgrade} />
    </div>
  );
}
