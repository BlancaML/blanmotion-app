// "Who is signed in right now?" — used by pages and server actions.
//
// AUTH_MODE=demo (Phase 1): the email is stored in a simple browser cookie.
//   ⚠️ That cookie is NOT secure — anyone could fake it. It's only for local testing.
// AUTH_MODE=supabase (Phase 2): "Sign in with Google" through Supabase. The session is checked
//   with Supabase on every request, so it can't be faked.

import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, getAllowedEmails, getAuthMode, isEmailAllowed } from "./config";

export type CurrentUser = {
  id: string; // demo mode: the email · Supabase: the user's id (a uuid)
  email: string;
  name: string;
  /** Your Google profile picture (Supabase mode), or null to show your initial instead. */
  avatarUrl: string | null;
};

/** Google sends the picture as `avatar_url` (and `picture`); only https links are used. */
export function avatarFromMetadata(meta: Record<string, unknown> | undefined): string | null {
  const url = [meta?.avatar_url, meta?.picture].find((v): v is string => typeof v === "string" && v.startsWith("https://"));
  return url ?? null;
}

function nameFromEmail(email: string) {
  const local = email.split("@")[0] ?? email;
  return local.charAt(0).toUpperCase() + local.slice(1);
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  if (getAuthMode() === "supabase") {
    const { createSupabaseServerClient } = await import("../supabase/server");
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    const u = data.user;
    if (!u?.email) return null;
    const fullName = typeof u.user_metadata?.full_name === "string" ? u.user_metadata.full_name.split(" ")[0] : null;
    return { id: u.id, email: u.email.toLowerCase(), name: fullName || nameFromEmail(u.email), avatarUrl: avatarFromMetadata(u.user_metadata) };
  }
  const email = (await cookies()).get(SESSION_COOKIE)?.value?.toLowerCase();
  if (!email) return null;
  return { id: email, email, name: nameFromEmail(email), avatarUrl: null };
}

/**
 * Use at the top of every protected page and server action.
 * The proxy already blocks visitors, but checking again here means
 * data can never be read or changed by someone who isn't allowed.
 */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isEmailAllowed(user.email, getAllowedEmails())) redirect("/blocked");
  return user;
}
