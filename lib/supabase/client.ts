import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "./config";
import { getSupabaseAuthCookieOptions } from "./cookie-options";

export function createClient() {
  const config = getSupabaseConfig();
  if (!config) return null;
  return createBrowserClient(config.url, config.key, {
    cookieOptions: getSupabaseAuthCookieOptions(
      typeof window !== "undefined" && window.location.protocol === "https:",
    ),
  });
}
