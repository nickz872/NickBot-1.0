import { useEffect, useRef } from "react";
import { AmbientOrb } from "./AmbientOrb";
import type { ChatMessage, Tier } from "./types";

interface ChatStreamProps {
  tier: Tier;
  messages: ChatMessage[];
  thinking?: boolean;
}

export function ChatStream({ tier, messages, thinking = false }: ChatStreamProps) {
  const viewport = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length > 2 && viewport.current) {
      viewport.current.scrollTop = viewport.current.scrollHeight;
    }
  }, [messages]);

  return (
    <main className="nb-chat-viewport" ref={viewport} aria-label="Conversation">
      <div className="nb-chat-width">
        <AmbientOrb tier={tier} state={thinking ? "thinking" : "idle"} />
        <div role="log" aria-label="Chat messages" aria-live="polite" className="nb-messages">
          {messages.map((message) => (
            <article key={message.id} className={`nb-message nb-message-${message.role}`}>
              {message.role === "user" ? (
                <p className="nb-user-bubble bg-nb-surface border border-nb-border">{message.text}</p>
              ) : (
                <div className="nb-reply">
                  <div className="nb-reply-name">NickBot 1.0</div>
                  <p>{message.text}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
