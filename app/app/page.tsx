import { redirect } from "next/navigation";
import { NickBotShell } from "@/components/NickBotShell";
import { createClient } from "@/lib/supabase/server";
import type { Tier } from "@/components/types";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/login");

  // Defense in depth: protect the page itself in addition to middleware.
  const authResult = await supabase.auth.getUser().catch(() => null);
  const user = authResult?.data.user;
  if (!authResult || authResult.error || !user || user.is_anonymous) redirect("/login");

  const { data, error: profileError } = await supabase
    .from("profiles")
    .select("tier, subscription_status, daily_messages_used")
    .eq("id", user.id)
    .maybeSingle();
  const profile = profileError ? null : data;

  // Entitlements come from a server-side, RLS-constrained profile read.
  // Default to Free if a profile is missing, unavailable, or inactive.
  const tier: Tier = profile?.tier === "pro" &&
    (profile.subscription_status === "active" || profile.subscription_status === "trialing")
    ? "pro"
    : "free";
  const used = profile?.daily_messages_used;
  const dailyMessagesUsed = typeof used === "number" && Number.isInteger(used)
    ? Math.max(0, used)
    : null;

  return (
    <NickBotShell
      tier={tier}
      dailyMessagesUsed={dailyMessagesUsed}
      profileNotice={profile ? null : "Your profile is unavailable. Ask an administrator to complete the profile setup."}
    />
  );
}
