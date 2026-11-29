// Supabase clients for the server.
//  • createSupabaseServerClient(): acts as the signed-in person (reads/writes their session cookies).
//  • createSupabaseServiceClient(): the server's own key, used only by the calendar feed
//    (calendar apps can't sign in). Never sent to the browser.

import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getServiceRoleKey, getSupabaseEnv } from "./env";

export async function createSupabaseServerClient() {
  const { url, anonKey } = getSupabaseEnv();
  const cookieStore = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Pages can't set cookies; the proxy refreshes the session on every request instead.
        }
      },
    },
  });
}

export function createSupabaseServiceClient() {
  const key = getServiceRoleKey();
  if (!key) return null;
  return createClient(getSupabaseEnv().url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
