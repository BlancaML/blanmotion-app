// The "gatekeeper". Next.js runs this BEFORE showing any page.
// It checks who you are and redirects you to /login (or "Access restricted") if needed.
// (In older Next.js versions this file was called middleware.ts.)
//
// AUTH_MODE=demo: reads the demo cookie.
// AUTH_MODE=supabase: asks Supabase who's signed in (and keeps the session fresh).

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decideAccess } from "@/lib/auth/access";
import { SESSION_COOKIE, getAllowedEmails, getAuthMode } from "@/lib/auth/config";
import { getSupabaseEnv } from "@/lib/supabase/env";

export async function proxy(request: NextRequest) {
  if (getAuthMode() === "supabase") return supabaseProxy(request);

  const email = request.cookies.get(SESSION_COOKIE)?.value ?? null;
  const decision = decideAccess(request.nextUrl.pathname, email, getAllowedEmails());
  if (decision.type === "redirect") {
    return NextResponse.redirect(new URL(decision.to, request.url));
  }
  return NextResponse.next();
}

async function supabaseProxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, anonKey } = getSupabaseEnv();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  // Checks the session with Supabase (and refreshes it). Don't remove: it keeps people signed in.
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email?.toLowerCase() ?? null;
  const decision = decideAccess(request.nextUrl.pathname, email, getAllowedEmails());

  if (decision.type === "redirect") {
    // Signed in with an email that isn't allowed: end the session and explain on the login page.
    if (decision.to === "/blocked") await supabase.auth.signOut();
    const target = decision.to === "/blocked" ? "/login?error=restricted" : decision.to;
    const redirect = NextResponse.redirect(new URL(target, request.url));
    // Carry over any cookie changes (refreshed or cleared session).
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }
  return response;
}

export const config = {
  // Run on every page except Next.js internals and static files (images, icons…), and the three
  // files that let the app be installed on a phone (they hold no personal data).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
