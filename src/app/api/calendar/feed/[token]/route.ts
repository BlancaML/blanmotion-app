// GET /api/calendar/feed/<secret> → the live calendar feed for Apple / Google Calendar.
//
// Calendar apps can't sign in, so this address is protected by a long random
// secret instead (create or reset it in Settings). Anyone with the address can
// read your planner, so treat it like a password.

import { getSystemStore } from "@/lib/data";
import { todayISO } from "@/lib/dates";
import { resolveTimeZone } from "@/lib/timezone";
import { ICS_HEADERS, getCalendarSync, isPlausibleToken } from "@/lib/integrations/calendar";
import { getAllowedEmails, isEmailAllowed } from "@/lib/auth/config";

export async function GET(_request: Request, ctx: RouteContext<"/api/calendar/feed/[token]">) {
  const { token } = await ctx.params;
  const clean = token.replace(/\.ics$/, "");
  const notFound = () => new Response("Calendar not found", { status: 404 });
  if (!isPlausibleToken(clean)) return notFound();

  // No sign-in here, so the "system" store is used (Supabase: the server-only service key).
  const store = await getSystemStore();
  if (!store) return notFound();
  const userId = await store.findUserIdByCalendarToken(clean);
  // Still respect the allow-list: removing someone's email also stops their feed.
  const email = userId ? await store.getUserEmail(userId) : null;
  if (!userId || !isEmailAllowed(email, getAllowedEmails())) return notFound();

  // No browser here: use the time zone your browser last reported (saved in your settings).
  const settings = await store.getSettings(userId);
  const timeZone = resolveTimeZone(null, settings.timeZone);
  const ics = await getCalendarSync(timeZone).buildFeed(store, userId, todayISO(timeZone));
  return new Response(ics, { headers: { ...ICS_HEADERS, "Content-Disposition": 'inline; filename="daily-life-hub.ics"' } });
}
