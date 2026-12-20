import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Profile, QuotaResult } from "@/types/database";

type BackendError =
  | "not_configured"
  | "unauthenticated"
  | "forbidden"
  | "profile_not_found"
  | "database_error";

export type BackendResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: BackendError };

async function authorizeUser(userId: string): Promise<BackendResult<true>> {
  try {
    const client = await createClient();
    if (!client) return { ok: false, reason: "not_configured" };

    const { data, error } = await client.auth.getUser();
    if (error || !data.user || data.user.is_anonymous) {
      return { ok: false, reason: "unauthenticated" };
    }
    if (data.user.id !== userId) return { ok: false, reason: "forbidden" };

    return { ok: true, data: true };
  } catch {
    return { ok: false, reason: "unauthenticated" };
  }
}

/** A caller cannot use the privileged backend to fetch another user's profile. */
export async function getUserProfile(userId: string): Promise<BackendResult<Profile>> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, reason: "not_configured" };

  const authorized = await authorizeUser(userId);
  if (!authorized.ok) return authorized;

  try {
    const { data, error } = await admin.from("profiles").select("*").eq("id", userId).maybeSingle();
    if (error) return { ok: false, reason: "database_error" };
    if (!data) return { ok: false, reason: "profile_not_found" };

    return { ok: true, data };
  } catch {
    return { ok: false, reason: "database_error" };
  }
}

function isQuotaResult(value: unknown): value is QuotaResult {
  if (typeof value !== "object" || value === null) return false;
  const result = value as Record<string, unknown>;

  if (result.allowed === true && result.tier === "pro") {
    return result.remaining === -1 && result.max_tokens === 2048;
  }
  if (result.allowed === true && result.tier === "free") {
    return typeof result.remaining === "number" &&
      Number.isInteger(result.remaining) &&
      result.remaining >= 0 && result.remaining <= 14 && result.max_tokens === 512;
  }
  return result.allowed === false && result.tier === "free" &&
    result.remaining === 0 && typeof result.reset_at === "string" &&
    Number.isFinite(Date.parse(result.reset_at));
}

/**
 * Atomically consumes one Free message, or returns the Pro token allowance.
 * Missing configuration, invalid identity and RPC failures fail closed.
 * Future callers must only continue when ok && data.allowed.
 */
export async function consumeDailyQuota(userId: string): Promise<BackendResult<QuotaResult>> {
  const admin = createAdminClient();
  if (!admin) return { ok: false, reason: "not_configured" };

  const authorized = await authorizeUser(userId);
  if (!authorized.ok) return authorized;

  try {
    const { data, error } = await admin.rpc("consume_daily_quota", { target_user_id: userId });
    if (error) {
      return { ok: false, reason: error.code === "P0002" ? "profile_not_found" : "database_error" };
    }
    if (!isQuotaResult(data)) return { ok: false, reason: "database_error" };

    return { ok: true, data };
  } catch {
    return { ok: false, reason: "database_error" };
  }
}
