// "Sync your calendars": several Google calendars + any number of Apple / .ics links, all
// copied into the planner. Each sync makes the planner match the calendar between 30 days
// ago and 6 months ahead. The same event coming from two calendars is only added once.

import type { ConnectedCalendar, DataStore, ExternalEvent } from "../data/types";
import { addDays, type ISODate } from "../dates";
import { GoogleCalendarClient, GoogleCalendarError, getGoogleAccess, googleEventsToPlanner, type GoogleCalendarInfo } from "../integrations/calendar/google";
import { CalendarFetchError, appTimeZone, fetchIcs, normaliseCalendarUrl, parseIcsEvents } from "../integrations/calendar/ics-import";

export const SYNC_PAST_DAYS = 30;
export const SYNC_FUTURE_DAYS = 180;
export const MAX_CALENDARS = 20;

/** Colours for Apple / other calendars, in the order they're added. */
export const ICS_COLORS = ["#a855f7", "#f97316", "#14b8a6", "#ec4899", "#64748b", "#eab308"];

export type SyncDeps = {
  today: ISODate;
  fetch?: typeof fetch;
  env?: Record<string, string | undefined>;
  timeZone?: string;
  now?: Date;
};

export const syncRange = (today: ISODate) => ({ from: addDays(today, -SYNC_PAST_DAYS), to: addDays(today, SYNC_FUTURE_DAYS) });

export type SyncResult = { ok: boolean; message: string; added: number; updated: number; removed: number };

const friendly = (error: unknown) =>
  error instanceof CalendarFetchError || error instanceof GoogleCalendarError ? error.message : "Something went wrong while syncing. Try again.";

async function googleClient(store: DataStore, userId: string, deps: SyncDeps) {
  const access = await getGoogleAccess(store, userId, { env: deps.env, fetch: deps.fetch, now: deps.now });
  if (access.status !== "connected") {
    throw new GoogleCalendarError(
      "auth",
      access.status === "expired" ? "Your Google access has expired. Sign out and sign in with Google again." : "Sign in with Google to sync Google calendars.",
    );
  }
  return new GoogleCalendarClient({ accessToken: access.accessToken, fetch: deps.fetch });
}

async function eventsFor(store: DataStore, userId: string, cal: ConnectedCalendar, deps: SyncDeps): Promise<ExternalEvent[]> {
  const range = syncRange(deps.today);
  const timeZone = deps.timeZone ?? appTimeZone();
  if (cal.kind === "ics") {
    return parseIcsEvents(await fetchIcs(cal.externalId, deps.fetch), range, timeZone);
  }
  const client = await googleClient(store, userId, deps);
  // A day of margin either side, so time zones never cut an event off.
  const events = await client.listEvents(cal.externalId, new Date(`${addDays(range.from, -1)}T00:00:00Z`), new Date(`${addDays(range.to, 1)}T23:59:59Z`));
  return googleEventsToPlanner(events, range, timeZone);
}

/** Sync one calendar into the planner and remember how it went. */
export async function syncCalendar(store: DataStore, userId: string, cal: ConnectedCalendar, deps: SyncDeps): Promise<SyncResult> {
  try {
    const events = await eventsFor(store, userId, cal, deps);
    const counts = await store.replaceExternalEvents(userId, cal, events, syncRange(deps.today));
    await store.updateCalendar(userId, cal.id, { lastSyncedAt: (deps.now ?? new Date()).toISOString(), lastError: null });
    // ("updated" includes unchanged events, so it isn't shown.)
    const parts = [counts.added && `${counts.added} new`, counts.removed && `${counts.removed} removed`].filter(Boolean);
    const total = counts.added + counts.updated;
    return { ok: true, message: `${cal.label}: ${parts.length ? parts.join(", ") : "up to date"} (${total} ${total === 1 ? "event" : "events"}).`, ...counts };
  } catch (error) {
    const message = friendly(error);
    if (!(error instanceof CalendarFetchError || error instanceof GoogleCalendarError)) {
      console.warn("[calendar-sync] failed:", error instanceof Error ? error.message : error);
    }
    await store.updateCalendar(userId, cal.id, { lastError: message });
    return { ok: false, message: `${cal.label}: ${message}`, added: 0, updated: 0, removed: 0 };
  }
}

export async function syncAllCalendars(store: DataStore, userId: string, deps: SyncDeps) {
  const calendars = (await store.listCalendars(userId)).filter((c) => c.enabled);
  const results: SyncResult[] = [];
  for (const cal of calendars) results.push(await syncCalendar(store, userId, cal, deps));
  return results;
}

// ---------- Google ----------

export type GoogleCalendarChoice = GoogleCalendarInfo & { connectedId: number | null; enabled: boolean };

/** Your Google calendars, marked with the ones already synced. */
export async function listGoogleCalendars(
  store: DataStore,
  userId: string,
  deps: SyncDeps,
): Promise<{ ok: true; calendars: GoogleCalendarChoice[] } | { ok: false; message: string; needsSignIn: boolean }> {
  try {
    const client = await googleClient(store, userId, deps);
    const [remote, saved] = await Promise.all([client.listCalendars(), store.listCalendars(userId)]);
    return {
      ok: true,
      calendars: remote.map((c) => {
        const match = saved.find((s) => s.kind === "google" && s.externalId === c.id);
        return { ...c, connectedId: match?.id ?? null, enabled: Boolean(match?.enabled) };
      }),
    };
  } catch (error) {
    return { ok: false, message: friendly(error), needsSignIn: error instanceof GoogleCalendarError && error.kind !== "other" };
  }
}

/** Turn one Google calendar on (and sync it now) or off (its events leave the planner). */
export async function setGoogleCalendar(store: DataStore, userId: string, info: GoogleCalendarInfo, enabled: boolean, deps: SyncDeps) {
  const saved = (await store.listCalendars(userId)).find((c) => c.kind === "google" && c.externalId === info.id);
  if (!enabled) {
    if (saved) await store.deleteCalendar(userId, saved.id);
    return { ok: true, message: `${info.summary} is no longer synced.`, added: 0, updated: 0, removed: 0 };
  }
  if (!saved && (await store.listCalendars(userId)).length >= MAX_CALENDARS) {
    return { ok: false, message: `You can connect up to ${MAX_CALENDARS} calendars.`, added: 0, updated: 0, removed: 0 };
  }
  const cal = await store.saveCalendar(userId, {
    kind: "google",
    externalId: info.id,
    label: info.summary.slice(0, 60),
    color: /^#[0-9a-f]{6}$/i.test(info.color) ? info.color : "#4285f4",
    enabled: true,
  });
  return syncCalendar(store, userId, cal, deps);
}

// ---------- Apple / other .ics links ----------

export async function addIcsCalendar(store: DataStore, userId: string, input: { label: unknown; url: unknown }, deps: SyncDeps) {
  const label = String(input.label ?? "").trim().slice(0, 60);
  const checked = normaliseCalendarUrl(String(input.url ?? ""));
  if (!checked.ok) return { ok: false, message: checked.error, added: 0, updated: 0, removed: 0 };
  const existing = await store.listCalendars(userId);
  if (existing.some((c) => c.kind === "ics" && c.externalId === checked.url)) {
    return { ok: false, message: "That calendar is already connected.", added: 0, updated: 0, removed: 0 };
  }
  if (existing.length >= MAX_CALENDARS) return { ok: false, message: `You can connect up to ${MAX_CALENDARS} calendars.`, added: 0, updated: 0, removed: 0 };

  // Check the link works before saving it.
  let events: ExternalEvent[];
  try {
    events = parseIcsEvents(await fetchIcs(checked.url, deps.fetch), syncRange(deps.today), deps.timeZone ?? appTimeZone());
  } catch (error) {
    return { ok: false, message: friendly(error), added: 0, updated: 0, removed: 0 };
  }
  const icsCount = existing.filter((c) => c.kind === "ics").length;
  const cal = await store.saveCalendar(userId, {
    kind: "ics",
    externalId: checked.url,
    label: label || new URL(checked.url).hostname.replace(/^www\./, ""),
    color: ICS_COLORS[icsCount % ICS_COLORS.length],
    enabled: true,
  });
  const counts = await store.replaceExternalEvents(userId, cal, events, syncRange(deps.today));
  await store.updateCalendar(userId, cal.id, { lastSyncedAt: (deps.now ?? new Date()).toISOString(), lastError: null });
  return { ok: true, message: `Connected “${cal.label}”: ${counts.added} events added${counts.skipped ? ` (${counts.skipped} already in your planner)` : ""}.`, ...counts };
}
