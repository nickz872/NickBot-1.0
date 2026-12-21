import { NextResponse, type NextRequest } from "next/server";
import { getAuthCallbackDestination } from "@/lib/supabase/auth-callback";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  let sessionEstablished = false;

  try {
    const supabase = await createClient();

    if (supabase && code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      sessionEstablished = !error;
    } else if (supabase && tokenHash && params.get("type") === "email") {
      // Also supports Supabase's documented token-hash magic-link template.
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
      sessionEstablished = !error;
    }
  } catch {
    // Never expose link credentials or raw auth error details in a redirect.
  }

  // Fixed same-origin paths only; never accept an arbitrary redirect target.
  const response = new NextResponse(null, { status: 307 });
  response.headers.set("Location", getAuthCallbackDestination(sessionEstablished));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
