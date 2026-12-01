// One helper every protected page and action starts with:
// "check the user is allowed, connect to the database, make sure they have starter data".

import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { requireUser } from "./auth/session";
import { getStore } from "./data";
import { todayISO } from "./dates";
import { ensureUserSetup } from "./services/dashboard";
import { TZ_COOKIE, isValidTimeZone, resolveTimeZone } from "./timezone";

// `cache` means: if several parts of the same page call this, it only runs once.
export const getAppContext = cache(async () => {
  const user = await requireUser();
  const store = await getStore();
  await ensureUserSetup(store, user.id);
  // Your own time zone (sent by your browser), so "today" is right wherever you are.
  const fromBrowser = (await cookies()).get(TZ_COOKIE)?.value;
  const settings = await store.getSettings(user.id);
  // Remember it (only when it changes), for the calendar feed and a new device's first visit.
  if (isValidTimeZone(fromBrowser) && fromBrowser !== settings.timeZone) {
    await store.updateSettings(user.id, { timeZone: fromBrowser });
  }
  const timeZone = resolveTimeZone(fromBrowser, settings.timeZone);
  return { user, store, today: todayISO(timeZone), timeZone };
});
