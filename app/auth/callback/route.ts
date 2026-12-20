import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  let destination = "/login?error=callback";

  try {
    const supabase = await createClient();

    if (supabase && code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) destination = "/app";
    } else if (supabase && tokenHash && params.get("type") === "email") {
      // Also supports Supabase's documented token-hash magic-link template.
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
      if (!error) destination = "/app";
    }
  } catch {
    // Never expose link credentials or raw auth error details in a redirect.
  }

  // Fixed same-origin paths only; never accept an arbitrary redirect target.
  const response = NextResponse.redirect(new URL(destination, request.url));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
