"use client";

import { useRef, useState } from "react";
import { Header } from "./Header";
import { ChatStream } from "./ChatStream";
import { InputDock } from "./InputDock";
import { UpgradeModal } from "./UpgradeModal";
import { createClient } from "@/lib/supabase/client";
import type { ChatMessage, Tier } from "./types";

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
interface ChatQuota { tier: Tier; remaining: number; reset_at: string | null }
interface ChatResponse {
  reply?: unknown;
  state?: unknown;
  error?: string;
  message?: string;
  reset_at?: unknown;
  quota?: ChatQuota;
}

export function NickBotShell({ tier: initialTier, dailyMessagesUsed: initialUsed, profileNotice }: NickBotShellProps) {
  const [tier, setTier] = useState(initialTier);
  const [dailyMessagesUsed, setDailyMessagesUsed] = useState(initialUsed);
  const [messages, setMessages] = useState<ChatMessage[]>(SAMPLE_MESSAGES);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [thinking, setThinking] = useState(false);
  const pending = useRef(false);
  const nextId = useRef(3);
  const session = useRef<string | null>(null);
  const history = useRef<HistoryTurn[]>([]);

  function updateQuota(quota: ChatQuota | undefined) {
    if (!quota || (quota.tier !== "free" && quota.tier !== "pro") || !Number.isInteger(quota.remaining)) return;
    if (quota.tier === "free" && (quota.remaining < 0 || quota.remaining > 15)) return;
    if (quota.tier === "pro" && quota.remaining !== -1) return;
    setTier(quota.tier);
    setDailyMessagesUsed(quota.tier === "free" ? 15 - quota.remaining : null);
  }

  async function sendMessage(message: string): Promise<boolean> {
    if (pending.current || signingOut) return false;
    pending.current = true;
    setThinking(true);
    setNotice(null);
    const id = nextId.current++;
    let succeeded = false;
    setMessages((previous) => [...previous, { id, role: "user", text: message }]);

    try {
      if (!session.current) session.current = crypto.randomUUID();
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({
          message,
          session_id: session.current,
          history: history.current.slice(-12),
        }),
      });
      const data: ChatResponse = await response.json();
      updateQuota(data.quota);
      if (response.status === 401) {
        window.location.replace("/login");
        return false;
      }
      if (response.status === 429 && data.error === "limit_reached") {
        setTier("free");
        setDailyMessagesUsed(15);
        const reset = typeof data.reset_at === "string" ? new Date(data.reset_at) : null;
        const resetNote = reset && Number.isFinite(reset.getTime()) ? ` Resets ${reset.toLocaleString()}.` : "";
        setNotice("Daily free limit reached." + resetNote);
        return false;
      }
      if (!response.ok || data.state !== "complete" || typeof data.reply !== "string") {
        setNotice(typeof data.message === "string" ? data.message : "NickBot could not respond. Please try again.");
        return false;
      }
      const reply = data.reply;
      const replyId = nextId.current++;
      setMessages((previous) => [...previous, { id: replyId, role: "nickbot", text: reply }]);
      history.current = [...history.current,
        { role: "user" as const, content: message },
        { role: "assistant" as const, content: reply.slice(0, 4000) },
      ].slice(-12);
      succeeded = true;
      return true;
    } catch {
      setNotice("Unable to connect to NickBot. Please try again.");
      return false;
    } finally {
      if (!succeeded) setMessages((previous) => previous.filter((item) => item.id !== id));
      pending.current = false;
      setThinking(false);
    }
  }

  function previewUpgrade() {
    setUpgradeOpen(false);
    setNotice("Billing connects in later milestone. No payment was initiated.");
  }

  async function signOut() {
    if (signingOut) return;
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

  return (
    <div className="nb-app bg-nb-canvas text-nb-primary font-sans" data-tier={tier}>
      <Header tier={tier} onUpgrade={() => setUpgradeOpen(true)} onSignOut={signOut} signingOut={signingOut} />
      <ChatStream tier={tier} messages={messages} thinking={thinking} />
      <InputDock tier={tier} dailyMessagesUsed={dailyMessagesUsed} onSend={sendMessage} busy={thinking || signingOut} notice={[profileNotice, notice].filter(Boolean).join(" ") || null} />
      <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} onPreviewUpgrade={previewUpgrade} />
    </div>
  );
}
