// "Who is signed in right now?" — used by pages and server actions.
//
// Phase 1 (demo): the email is stored in a simple browser cookie.
//   ⚠️ That cookie is NOT secure — anyone could fake it. It's only for local testing.
// Phase 2 (Supabase): replace the body of `getCurrentUser` with
//   `const { data } = await supabase.auth.getUser()` — the rest of the app stays the same.

import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, getAllowedEmails, isEmailAllowed } from "./config";

export type CurrentUser = {
  id: string; // Phase 1: the email. Phase 2: the Supabase user id.
  email: string;
  name: string;
};

function nameFromEmail(email: string) {
  const local = email.split("@")[0] ?? email;
  return local.charAt(0).toUpperCase() + local.slice(1);
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const email = (await cookies()).get(SESSION_COOKIE)?.value?.toLowerCase();
  if (!email) return null;
  return { id: email, email, name: nameFromEmail(email) };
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
