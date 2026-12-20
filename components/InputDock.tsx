import { useState, type FormEvent } from "react";
import type { Tier } from "./types";

interface InputDockProps {
  tier: Tier;
  onSend: (message: string) => void;
  notice: string | null;
}

export function InputDock({ tier, onSend, notice }: InputDockProps) {
  const [draft, setDraft] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message) return;
    onSend(message);
    setDraft("");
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
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Message NickBot…"
            className="nb-message-input"
          />
          <button type="submit" className="nb-btn-metallic nb-send" disabled={!draft.trim()}>
            Send <span aria-hidden="true">↑</span>
          </button>
        </form>
        <div className="nb-quota" aria-live="polite">
          <span className="nb-quota-track" aria-hidden="true"><span /></span>
          <span>{tier === "free" ? "15 / 15 daily messages remaining · Free Plan" : "Unlimited fair-use · Pro Plan"}</span>
        </div>
      </div>
    </footer>
  );
}
