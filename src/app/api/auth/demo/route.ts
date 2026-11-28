// POST /api/auth/demo — the two demo sign-in buttons on /login.
// Only works while AUTH_MODE is "demo". Phase 2 replaces this with Google sign-in.

import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/access";
import { SESSION_COOKIE, getAuthMode, getDemoEmails } from "@/lib/auth/config";

export async function POST(request: NextRequest) {
  if (getAuthMode() !== "demo") {
    return new NextResponse("Demo sign-in is turned off.", { status: 404 });
  }

  const form = await request.formData();
  const demo = getDemoEmails();
  const email = form.get("account") === "blocked" ? demo.blocked : demo.allowed;

  // 303 = "go and GET this page now" (the standard reply after a form POST).
  const response = NextResponse.redirect(new URL(safeNextPath(form.get("next")), request.url), 303);
  response.cookies.set(SESSION_COOKIE, email, {
    httpOnly: true, // page scripts can't read it
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // one week
  });
  return response;
}
