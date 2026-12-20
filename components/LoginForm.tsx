"use client";

import { useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

interface LoginFormProps {
  configured: boolean;
  callbackFailed: boolean;
}

interface Status {
  kind: "success" | "error";
  message: string;
}

export function LoginForm({ configured, callbackFailed }: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<Status | null>(
    callbackFailed ? { kind: "error", message: "That sign-in link could not be verified. Please request a new one." } : null,
  );
  const emailInput = useRef<HTMLInputElement>(null);

  async function sendMagicLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configured || sending) return;
    setStatus(null);

    if (!email.trim() || !emailInput.current?.validity.valid) {
      setStatus({ kind: "error", message: "Enter a valid email address." });
      emailInput.current?.focus();
      return;
    }

    setSending(true);
    try {
      const supabase = createClient();
      if (!supabase) {
        setStatus({ kind: "error", message: "Supabase setup is required before sending a link." });
        return;
      }

      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: true,
          emailRedirectTo: new URL("/auth/callback", window.location.origin).toString(),
        },
      });

      if (error) {
        if (error.status === 429 || error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit") {
          setStatus({ kind: "error", message: "Too many requests. Wait a moment before requesting another link." });
        } else if (error.code === "email_address_invalid" || error.code === "validation_failed") {
          setStatus({ kind: "error", message: "Enter a valid email address." });
        } else {
          setStatus({ kind: "error", message: "A sign-in link could not be sent. Please try again later." });
        }
        return;
      }

      setStatus({ kind: "success", message: "Magic link sent. Check your inbox and open it to sign in." });
    } catch {
      setStatus({ kind: "error", message: "Could not connect to authentication. Please try again." });
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="nb-login-card" aria-labelledby="login-title">
      <h2 id="login-title">Sign in to <span className="nb-metallic-text">NickBot</span></h2>
      <p className="nb-login-description">Enter your email to receive a secure sign-in link.</p>
      {!configured && (
        <p className="nb-login-status" role="status">
          Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to enable sign-in.
        </p>
      )}
      <form className="nb-login-form" onSubmit={sendMagicLink} noValidate>
        <label htmlFor="email">Email address</label>
        <input
          ref={emailInput}
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          maxLength={254}
          placeholder="you@example.com"
          className="nb-login-input nb-metallic-border"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={!configured || sending}
          aria-describedby={status ? "login-status" : undefined}
        />
        <button type="submit" className="nb-btn-metallic nb-login-submit" disabled={!configured || sending}>
          {sending ? "Sending…" : "Send Magic Link"}
        </button>
      </form>
      {configured && status && (
        <p id="login-status" className={`nb-login-status nb-login-status-${status.kind}`} role={status.kind === "error" ? "alert" : "status"}>
          {status.message}
        </p>
      )}
    </section>
  );
}
