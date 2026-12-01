// The "contract" for getting planner events into an outside calendar.
//
// Phase 1 — IcsFeedSync: we publish an .ics file / feed address. Your calendar app
//   downloads it (once, or every hour if you subscribe). Nothing is pushed.
// Phase 2 — a GoogleCalendarSync could implement `pushItem` / `removeItem` with the
//   Google Calendar API (OAuth "calendar.events" permission) to write events directly.

import { addDays, type ISODate } from "../../dates";
import type { DataStore, PlannerItem } from "../../data/types";
import { buildIcs } from "./ics";

export interface CalendarSync {
  readonly id: "ics" | "google";
  readonly label: string;
  /** The full calendar as text (only for feed-based syncs). */
  buildFeed(store: DataStore, userId: string, today: ISODate): Promise<string>;
  /** Push-based syncs (Phase 2) write each change straight into the outside calendar. */
  pushItem?(item: PlannerItem): Promise<void>;
  removeItem?(itemId: number): Promise<void>;
}

export class IcsFeedSync implements CalendarSync {
  readonly id = "ics" as const;
  readonly label = ".ics file & subscription feed";

  constructor(private readonly opts: { timeZone?: string } = {}) {}

  async buildFeed(store: DataStore, userId: string, today: ISODate) {
    // The last 3 months and the next 12: enough for a calendar, small enough to load fast.
    // Only your own items: events copied in from Google / Apple stay in their own calendars (no echo, no duplicates).
    const items = await store.listPlannerItems(userId, { from: addDays(today, -90), to: addDays(today, 365), includeExternal: false });
    return buildIcs(items, { includeAlarms: true, timeZone: this.opts.timeZone });
  }
}

/** `timeZone`: the person's own (from their browser / settings); APP_TIMEZONE is only a fallback. */
export function getCalendarSync(timeZone?: string): CalendarSync {
  return new IcsFeedSync({ timeZone: timeZone || process.env.APP_TIMEZONE || undefined });
}

export const ICS_HEADERS = { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, no-store" };

/** Feed tokens are long random strings; reject anything else before touching the database. */
export const isPlausibleToken = (token: string) => /^[A-Za-z0-9_-]{32,128}$/.test(token);
