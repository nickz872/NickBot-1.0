export interface SupabaseAuthCookieOptions {
  path: "/";
  sameSite: "none" | "lax";
  secure: boolean;
}

/**
 * Determine whether the browser-facing request is HTTPS. In Manus Preview the
 * app server can receive HTTP internally, so prefer the proxy's forwarded
 * scheme over the internal request URL.
 */
export function isSecureCookieContext(
  requestHeaders: Pick<Headers, "get">,
  fallbackProtocol?: string,
): boolean {
  const forwardedProtocol = requestHeaders
    .get("x-forwarded-proto")
    ?.split(",")[0]
    .trim()
    .toLowerCase();

  if (forwardedProtocol === "https") return true;
  if (forwardedProtocol === "http") return false;

  const browserOrigin = requestHeaders.get("origin") ?? requestHeaders.get("referer");
  if (browserOrigin) {
    try {
      return new URL(browserOrigin).protocol === "https:";
    } catch {
      // Ignore malformed forwarding metadata and use the framework fallback.
    }
  }

  return fallbackProtocol === "https:";
}

/** Supabase SSR defaults SameSite to Lax; embedded HTTPS Preview needs None+Secure. */
export function getSupabaseAuthCookieOptions(
  isSecureContext: boolean,
): SupabaseAuthCookieOptions {
  return {
    path: "/",
    sameSite: isSecureContext ? "none" : "lax",
    secure: isSecureContext,
  };
}
