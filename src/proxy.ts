// The "gatekeeper". Next.js runs this BEFORE showing any page.
// It checks who you are and redirects you to /login or /blocked if needed.
// (In older Next.js versions this file was called middleware.ts.)

import { NextResponse, type NextRequest } from "next/server";
import { decideAccess } from "@/lib/auth/access";
import { SESSION_COOKIE, getAllowedEmails } from "@/lib/auth/config";

export function proxy(request: NextRequest) {
  // Phase 2: read the Supabase session here instead of the demo cookie.
  const email = request.cookies.get(SESSION_COOKIE)?.value ?? null;
  const decision = decideAccess(request.nextUrl.pathname, email, getAllowedEmails());

  if (decision.type === "redirect") {
    return NextResponse.redirect(new URL(decision.to, request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Run on every page except Next.js internals and static files (images, icons…).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
