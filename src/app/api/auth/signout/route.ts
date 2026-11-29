// POST /api/auth/signout — signs you out and returns to /login.

import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, getAuthMode } from "@/lib/auth/config";

export async function POST(request: NextRequest) {
  if (getAuthMode() === "supabase") {
    const { createSupabaseServerClient } = await import("@/lib/supabase/server");
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  const response = NextResponse.redirect(new URL("/login", request.url), 303);
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
