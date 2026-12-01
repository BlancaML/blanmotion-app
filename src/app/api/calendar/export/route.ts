// GET /api/calendar/export → downloads your planner as "daily-life-hub.ics".
// Needs you to be signed in (the gatekeeper and getAppContext both check).

import { getAppContext } from "@/lib/app-context";
import { ICS_HEADERS, getCalendarSync } from "@/lib/integrations/calendar";

export async function GET() {
  const { user, store, today, timeZone } = await getAppContext();
  const ics = await getCalendarSync(timeZone).buildFeed(store, user.id, today);
  return new Response(ics, {
    headers: { ...ICS_HEADERS, "Content-Disposition": 'attachment; filename="daily-life-hub.ics"' },
  });
}
