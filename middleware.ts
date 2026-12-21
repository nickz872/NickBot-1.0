import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { getSupabaseAuthCookieOptions, isSecureCookieContext } from "@/lib/supabase/cookie-options";

export async function middleware(request: NextRequest) {
  const isChat = request.nextUrl.pathname === "/app" || request.nextUrl.pathname.startsWith("/app/");
  const config = getSupabaseConfig();
  let response = NextResponse.next({ request });

  function finish(destination?: "/login" | "/app") {
    if (destination) {
      const redirectResponse = NextResponse.redirect(new URL(destination, request.url));
      response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
      response = redirectResponse;
    }
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  if (!config) return finish(isChat ? "/login" : undefined);

  const supabase = createServerClient(config.url, config.key, {
    cookieOptions: getSupabaseAuthCookieOptions(
      isSecureCookieContext(request.headers, request.nextUrl.protocol),
    ),
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        const previousCookies = response.cookies.getAll();
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        previousCookies.forEach((cookie) => response.cookies.set(cookie));
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Verify the signed session with the Auth server; do not trust getSession().
  let authenticated = false;
  try {
    const { data, error } = await supabase.auth.getUser();
    authenticated = !error && !!data.user && !data.user.is_anonymous;
  } catch {
    // Authentication errors fail closed.
  }

  if (!authenticated && isChat) return finish("/login");
  if (authenticated && request.nextUrl.pathname === "/login") return finish("/app");
  return finish();
}

export const config = {
  matcher: ["/app/:path*", "/login"],
};
