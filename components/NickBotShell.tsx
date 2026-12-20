"use client";

import { useState } from "react";
import { Header } from "./Header";
import { ChatStream } from "./ChatStream";
import { InputDock } from "./InputDock";
import { UpgradeModal } from "./UpgradeModal";
import type { ChatMessage, Tier } from "./types";

const SAMPLE_MESSAGES: ChatMessage[] = [
  { id: 1, role: "user", text: "Hey NickBot, what can you help me with?" },
  { id: 2, role: "nickbot", text: "Hey. I can help you think clearly, explore ideas and turn questions into actionable next steps. What are we working on today?" },
];

export function NickBotShell() {
  const [tier, setTier] = useState<Tier>("free");
  const [messages, setMessages] = useState<ChatMessage[]>(SAMPLE_MESSAGES);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  function sendPreview(message: string) {
    setMessages((previous) => [...previous, { id: previous.length + 1, role: "user", text: message }]);
    setNotice("UI preview only. Live responses connect in a later milestone.");
  }

  function previewUpgrade() {
    setUpgradeOpen(false);
    setNotice("Billing connects in later milestone. No payment was initiated.");
  }

  return (
    <div className="nb-app bg-nb-canvas text-nb-primary font-sans" data-tier={tier}>
      <Header
        tier={tier}
        onToggleTier={() => { setTier((previous) => previous === "free" ? "pro" : "free"); setNotice(null); }}
        onUpgrade={() => setUpgradeOpen(true)}
      />
      <ChatStream tier={tier} messages={messages} />
      <InputDock tier={tier} onSend={sendPreview} notice={notice} />
      <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} onPreviewUpgrade={previewUpgrade} />
    </div>
  );
}
