/** The only client-visible credentials are the Supabase project URL and public key. */
export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !key) return null;

  try {
    const parsedUrl = new URL(url);
    if (!["https:", "http:"].includes(parsedUrl.protocol)) return null;
    // Never intentionally use a Supabase secret/service-role key in the browser.
    if (key.startsWith("sb_secret_")) return null;
    return { url, key };
  } catch {
    return null;
  }
}
