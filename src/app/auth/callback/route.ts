// GET /auth/callback → Google sends you back here after signing in.
// 1) Swap the one-time code for a Supabase session.
// 2) Check your email is on ALLOWED_EMAILS. If not: sign out and show "Access restricted".
// 3) Save Google's calendar tokens (so "Sync your calendars" can read your Google calendars).

import { NextResponse, type NextRequest } from "next/server";
import { afterGoogleSignIn } from "@/lib/auth/access";
import { getAllowedEmails } from "@/lib/auth/config";
import { SupabaseStore } from "@/lib/data/supabase";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/login?error=google", request.url));

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.session) return NextResponse.redirect(new URL("/login?error=google", request.url));

  const decision = afterGoogleSignIn(data.user?.email, getAllowedEmails(), request.nextUrl.searchParams.get("next"));
  if (decision.type === "restricted") {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL(decision.to, request.url));
  }

  // Google's tokens are only handed over right now, so keep them (Row Level Security: only you can read them).
  const { provider_token: accessToken, provider_refresh_token: refreshToken } = data.session;
  if (accessToken) {
    try {
      await new SupabaseStore(supabase).saveGoogleTokens(data.user.id, {
        accessToken,
        refreshToken: refreshToken ?? null,
        expiresAt: new Date(Date.now() + 55 * 60_000).toISOString(), // Google tokens last an hour
      });
    } catch (e) {
      console.warn("[auth] couldn't save Google calendar access:", e instanceof Error ? e.message : e);
    }
  }
  return NextResponse.redirect(new URL(decision.to, request.url));
}
