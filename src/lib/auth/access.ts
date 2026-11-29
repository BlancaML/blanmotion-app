// The access rules, written as one plain function so they're easy to test:
// "Given this web address and this signed-in email, may the visitor see it?"

import { isEmailAllowed } from "./config";

export type AccessDecision = { type: "allow" } | { type: "redirect"; to: string };

/** Pages anyone can open, even when signed out. */
const PUBLIC_PATHS = ["/login", "/blocked"];
/**
 * Always reachable:
 * - sign-in / sign-out endpoints (including Google's /auth/login and /auth/callback);
 * - the calendar feed, which calendar apps open without a cookie. It checks its own secret token.
 */
const PUBLIC_PREFIXES = ["/api/auth/", "/api/calendar/feed/", "/auth/"];

export function decideAccess(pathname: string, email: string | null, allowed: string[]): AccessDecision {
  if (PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) return { type: "allow" };

  // 1) Not signed in → go to the login page (and remember where they wanted to go).
  if (!email) {
    if (PUBLIC_PATHS.includes(pathname)) return { type: "allow" };
    const next = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname)}`;
    return { type: "redirect", to: `/login${next}` };
  }

  // 2) Signed in, but the email isn't on the allowed list → "Access restricted".
  if (!isEmailAllowed(email, allowed)) {
    return pathname === "/blocked" ? { type: "allow" } : { type: "redirect", to: "/blocked" };
  }

  // 3) Signed in and allowed. No need to see the login/blocked pages.
  if (PUBLIC_PATHS.includes(pathname)) return { type: "redirect", to: "/" };
  return { type: "allow" };
}

/** Only allow redirects to our own pages (e.g. "/habits"), never to other websites. */
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//")) return "/";
  return next;
}

/**
 * After Google sign-in: may this email use the app?
 * Not on ALLOWED_EMAILS → the session is ended and they see "Access restricted" on the login page.
 */
export function afterGoogleSignIn(email: string | null | undefined, allowed: string[], next: unknown) {
  if (!email || !isEmailAllowed(email, allowed)) return { type: "restricted" as const, to: "/login?error=restricted" };
  return { type: "signed-in" as const, to: safeNextPath(next) };
}
