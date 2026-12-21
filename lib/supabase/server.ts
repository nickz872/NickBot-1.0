import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { getSupabaseConfig } from "./config";
import { getSupabaseAuthCookieOptions, isSecureCookieContext } from "./cookie-options";

export async function createClient() {
  const config = getSupabaseConfig();
  if (!config) return null;

  const cookieStore = await cookies();
  const requestHeaders = await headers();

  return createServerClient(config.url, config.key, {
    cookieOptions: getSupabaseAuthCookieOptions(isSecureCookieContext(requestHeaders)),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot mutate response cookies. Middleware
          // refreshes their sessions; Route Handlers can persist cookies.
        }
      },
    },
  });
}
