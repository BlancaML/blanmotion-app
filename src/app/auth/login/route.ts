// GET /auth/login → starts "Sign in with Google" (AUTH_MODE=supabase only).
// Asks for your email + read-only access to your Google calendars, and for a "refresh token"
// so the planner can keep syncing your calendars after the first hour.

import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/access";
import { getAuthMode } from "@/lib/auth/config";
import { GOOGLE_CALENDAR_SCOPE } from "@/lib/integrations/calendar/google";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  if (getAuthMode() !== "supabase") return NextResponse.redirect(new URL("/login", request.url));

  const next = safeNextPath(request.nextUrl.searchParams.get("next"));
  const callback = new URL("/auth/callback", request.url);
  callback.searchParams.set("next", next);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callback.toString(),
      scopes: GOOGLE_CALENDAR_SCOPE,
      queryParams: { access_type: "offline", prompt: "consent" },
    },
  });
  if (error || !data.url) return NextResponse.redirect(new URL("/login?error=google", request.url));
  return NextResponse.redirect(data.url);
}
