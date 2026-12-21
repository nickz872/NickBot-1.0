import { useState, type FormEvent } from "react";
import type { Tier } from "./types";

interface InputDockProps {
  tier: Tier;
  dailyMessagesUsed: number | null;
  onSend: (message: string) => boolean;
  onStop: () => void;
  generating: boolean;
  disabled: boolean;
  notice: string | null;
}

export function InputDock({ tier, dailyMessagesUsed, onSend, onStop, generating, disabled, notice }: InputDockProps) {
  const [draft, setDraft] = useState("");
  const remaining = dailyMessagesUsed === null ? null : Math.max(0, Math.min(15, 15 - dailyMessagesUsed));
  const quotaLabel = tier === "pro"
    ? "Unlimited messages · Pro Plan"
    : remaining === null
      ? "Quota unavailable · Free Plan"
      : `${remaining} / 15 daily messages remaining · Free Plan`;
  const quotaPercent = tier === "pro" ? 100 : remaining === null ? 0 : (remaining / 15) * 100;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || generating || disabled) return;
    if (onSend(message)) setDraft("");
  }

  return (
    <footer className="nb-dock-region">
      <div className="nb-dock-width">
        {notice && <p className="nb-notice" role="status">{notice}</p>}
        <form onSubmit={handleSubmit} className="nb-input-dock nb-metallic-border">
          <label className="sr-only" htmlFor="message">Message NickBot</label>
          <input
            id="message"
            name="message"
            type="text"
            autoComplete="off"
            maxLength={4000}
            disabled={generating || disabled}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Message NickBot…"
            className="nb-message-input"
          />
          {generating ? (
            <button key="stop" type="button" className="nb-btn-metallic nb-send nb-stop" onClick={onStop}
              aria-label="Stop generation">Stop <span aria-hidden="true">■</span></button>
          ) : (
            <button key="send" type="submit" className="nb-btn-metallic nb-send" disabled={disabled || !draft.trim()}>
              Send <span aria-hidden="true">↑</span>
            </button>
          )}
        </form>
        <div className="nb-quota" aria-live="polite">
          <span className="nb-quota-track" aria-hidden="true"><span style={{ width: `${quotaPercent}%` }} /></span>
          <span>{quotaLabel}</span>
        </div>
      </div>
    </footer>
  );
}
