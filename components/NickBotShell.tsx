"use client";

import { useState } from "react";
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

export function NickBotShell({ tier, dailyMessagesUsed, profileNotice }: NickBotShellProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(SAMPLE_MESSAGES);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  function sendPreview(message: string) {
    setMessages((previous) => [...previous, { id: previous.length + 1, role: "user", text: message }]);
    setNotice("UI preview only. Live responses connect in a later milestone.");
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
      if (!supabase) {
        setNotice("Supabase is not configured.");
        return;
      }
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) {
        setNotice("Sign-out failed. Please try again.");
        return;
      }
      window.location.replace("/login");
    } catch {
      setNotice("Sign-out failed. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="nb-app bg-nb-canvas text-nb-primary font-sans" data-tier={tier}>
      <Header
        tier={tier}
        onUpgrade={() => setUpgradeOpen(true)}
        onSignOut={signOut}
        signingOut={signingOut}
      />
      <ChatStream tier={tier} messages={messages} />
      <InputDock tier={tier} dailyMessagesUsed={dailyMessagesUsed} onSend={sendPreview} notice={[profileNotice, notice].filter(Boolean).join(" ") || null} />
      <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} onPreviewUpgrade={previewUpgrade} />
    </div>
  );
}
