// Supabase settings from .env.local / Cloudflare. The URL and the anon ("publishable") key are
// safe to expose; the service-role key is a secret that only the server may use.

export function getSupabaseEnv(env: Record<string, string | undefined> = process.env) {
  const url = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const anonKey = (env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "").trim();
  if (!url || !anonKey) {
    throw new Error("Supabase isn't configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local (see README → Phase 2).");
  }
  return { url, anonKey };
}

export function getServiceRoleKey(env: Record<string, string | undefined> = process.env) {
  return (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || "").trim() || null;
}
