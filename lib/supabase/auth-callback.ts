export type AuthCallbackDestination = "/app" | "/login?error=callback";

/** Return only fixed same-origin paths; never accept a request-supplied destination. */
export function getAuthCallbackDestination(
  sessionEstablished: boolean,
): AuthCallbackDestination {
  return sessionEstablished ? "/app" : "/login?error=callback";
}
