import assert from "node:assert/strict";
import test from "node:test";
import { getAuthCallbackDestination } from "../lib/supabase/auth-callback.ts";
import {
  getSupabaseAuthCookieOptions,
  isSecureCookieContext,
} from "../lib/supabase/cookie-options.ts";

test("HTTPS preview uses cross-site eligible secure auth cookies", () => {
  const options = getSupabaseAuthCookieOptions(
    isSecureCookieContext(new Headers({ "x-forwarded-proto": "https" }), "http:"),
  );

  assert.deepEqual(options, { path: "/", sameSite: "none", secure: true });
});

test("local HTTP keeps non-Secure Lax cookies", () => {
  const options = getSupabaseAuthCookieOptions(
    isSecureCookieContext(new Headers({ "x-forwarded-proto": "http" }), "http:"),
  );

  assert.deepEqual(options, { path: "/", sameSite: "lax", secure: false });
});

test("first forwarded scheme wins over internal HTTP and browser-origin fallback", () => {
  assert.equal(
    isSecureCookieContext(
      new Headers({ "x-forwarded-proto": "https, http", origin: "http://internal" }),
      "http:",
    ),
    true,
  );
  assert.equal(
    isSecureCookieContext(
      new Headers({ "x-forwarded-proto": "http", origin: "https://public.example" }),
      "https:",
    ),
    false,
  );
});

test("origin and framework protocol are safe fallbacks when no proxy scheme exists", () => {
  assert.equal(isSecureCookieContext(new Headers({ origin: "https://preview.example" })), true);
  assert.equal(isSecureCookieContext(new Headers(), "https:"), true);
  assert.equal(isSecureCookieContext(new Headers(), "http:"), false);
});

test("verified callback uses only the fixed /app redirect", () => {
  assert.equal(getAuthCallbackDestination(true), "/app");
});

test("failed callback uses only the fixed sanitized login redirect", () => {
  assert.equal(getAuthCallbackDestination(false), "/login?error=callback");
});
