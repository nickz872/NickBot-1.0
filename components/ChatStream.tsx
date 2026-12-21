import { useEffect, useRef } from "react";
import { AmbientOrb } from "./AmbientOrb";
import type { ChatMessage, OrbState, Tier } from "./types";

interface ChatStreamProps {
  tier: Tier;
  messages: ChatMessage[];
  state?: OrbState;
}

export function ChatStream({ tier, messages, state = "idle" }: ChatStreamProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const previousLength = useRef(messages.length);
  const previousTop = useRef(0);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    const added = messages.length > previousLength.current;
    previousLength.current = messages.length;
    // Only follow streaming deltas while the reader is near the bottom.
    // A new user submission intentionally returns to the conversation tail.
    if (added) following.current = true;
    if (!following.current || messages.length <= 2) return;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const node = viewport.current;
      if (node && following.current) {
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        // Frequent token updates use immediate scrolling to avoid piling up
        // smooth-scroll animations. New turns may smoothly move into view.
        node.scrollTo({ top: node.scrollHeight, behavior: added && !reduceMotion ? "smooth" : "auto" });
      }
      frame.current = null;
    });
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [messages]);

  return (
    <main className="nb-chat-viewport" ref={viewport} aria-label="Conversation" onScroll={() => {
      const node = viewport.current;
      if (!node) return;
      const nearBottom = node.scrollHeight - node.scrollTop - node.clientHeight < 80;
      if (nearBottom) following.current = true;
      else if (node.scrollTop < previousTop.current - 1) following.current = false;
      previousTop.current = node.scrollTop;
    }}>
      <div className="nb-chat-width">
        <AmbientOrb tier={tier} state={state} />
        <div role="log" aria-label="Chat messages" aria-live="polite" aria-busy={state === "responding"} className="nb-messages">
          {messages.map((message) => (
            <article key={message.id} className={`nb-message nb-message-${message.role}`}>
              {message.role === "user" ? (
                <p className="nb-user-bubble bg-nb-surface border border-nb-border">{message.text}</p>
              ) : (
                <div className="nb-reply">
                  <div className="nb-reply-name">NickBot 1.0</div>
                  {message.text && <p>{message.text}</p>}
                  {message.status && <p className="nb-reply-status" role="status">{message.status}</p>}
                  {!message.text && !message.status && <p className="nb-reply-status">Thinking…</p>}
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
