// Google Calendar (API v3, read-only): your list of calendars and their events.
// The access token comes from "Sign in with Google" (Supabase), which asks for the
// calendar.readonly permission. Tokens are refreshed with GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET.

import type { DataStore, ExternalEvent } from "../../data/types";
import type { ISODate } from "../../dates";
import { appTimeZone, eventsToPlanner } from "./ics-import";

export const GOOGLE_CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";
const API = "https://www.googleapis.com/calendar/v3";

export class GoogleCalendarError extends Error {
  constructor(
    readonly kind: "auth" | "permission" | "other",
    message: string,
  ) {
    super(message);
  }
}

export type GoogleCalendarInfo = { id: string; summary: string; color: string; primary: boolean };

type GoogleEvent = {
  id?: string;
  iCalUID?: string;
  status?: string;
  summary?: string;
  location?: string;
  description?: string;
  eventType?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
};

export class GoogleCalendarClient {
  constructor(private readonly opts: { accessToken: string; fetch?: typeof fetch }) {}

  private async get<T>(url: string): Promise<T> {
    const doFetch = this.opts.fetch ?? fetch;
    let res: Response;
    try {
      res = await doFetch(url, { headers: { Authorization: `Bearer ${this.opts.accessToken}` }, signal: AbortSignal.timeout(20_000) });
    } catch {
      throw new GoogleCalendarError("other", "Couldn't reach Google Calendar. Check your connection.");
    }
    if (res.status === 401) throw new GoogleCalendarError("auth", "Your Google sign-in has expired. Sign out and sign in with Google again.");
    if (res.status === 403) {
      throw new GoogleCalendarError("permission", "Google Calendar access wasn't granted. Sign in again and allow “See your calendars”.");
    }
    if (!res.ok) throw new GoogleCalendarError("other", "Google Calendar didn't answer just now. Try again in a minute.");
    return (await res.json()) as T;
  }

  /** Every calendar you can see: primary, shared, work, birthdays, holidays… */
  async listCalendars(): Promise<GoogleCalendarInfo[]> {
    const out: GoogleCalendarInfo[] = [];
    let page: string | undefined;
    for (let i = 0; i < 5; i++) {
      const qs = new URLSearchParams({ minAccessRole: "reader", maxResults: "250", ...(page ? { pageToken: page } : {}) });
      const data = await this.get<{
        items?: { id: string; summary?: string; summaryOverride?: string; backgroundColor?: string; primary?: boolean; hidden?: boolean }[];
        nextPageToken?: string;
      }>(`${API}/users/me/calendarList?${qs}`);
      for (const c of data.items ?? []) {
        if (c.hidden) continue;
        out.push({ id: c.id, summary: c.summaryOverride || c.summary || c.id, color: c.backgroundColor || "#4285f4", primary: Boolean(c.primary) });
      }
      page = data.nextPageToken;
      if (!page) break;
    }
    return out.sort((a, b) => Number(b.primary) - Number(a.primary) || a.summary.localeCompare(b.summary));
  }

  /** Events between two moments. Repeating events come back as separate instances. */
  async listEvents(calendarId: string, timeMin: Date, timeMax: Date): Promise<GoogleEvent[]> {
    const out: GoogleEvent[] = [];
    let page: string | undefined;
    for (let i = 0; i < 5; i++) {
      const qs = new URLSearchParams({
        singleEvents: "true",
        orderBy: "startTime",
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
        maxResults: "2500",
        ...(page ? { pageToken: page } : {}),
      });
      const data = await this.get<{ items?: GoogleEvent[]; nextPageToken?: string }>(
        `${API}/calendars/${encodeURIComponent(calendarId)}/events?${qs}`,
      );
      out.push(...(data.items ?? []));
      page = data.nextPageToken;
      if (!page) break;
    }
    return out;
  }
}

/** Google events → planner events. The iCalendar UID is used so the same event from Apple isn't imported twice. */
export function googleEventsToPlanner(events: GoogleEvent[], range: { from: ISODate; to: ISODate }, timeZone = appTimeZone()): ExternalEvent[] {
  const items = events
    .filter((e) => e.status !== "cancelled" && (e.start?.date || e.start?.dateTime))
    .map((e) => ({
      uid: e.iCalUID || e.id || `${e.summary}-${e.start?.date ?? e.start?.dateTime}`,
      title: e.summary ?? "",
      start: e.start!.date ? { allDay: true as const, date: e.start!.date } : { allDay: false as const, instant: new Date(e.start!.dateTime!) },
      end: e.end?.date ? { allDay: true as const, date: e.end.date } : e.end?.dateTime ? { allDay: false as const, instant: new Date(e.end.dateTime) } : null,
      location: e.location ?? null,
      notes: e.description ? e.description.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : null,
      category: e.eventType === "birthday" ? ("birthday" as const) : undefined,
    }));
  return eventsToPlanner(items, range, timeZone);
}

// ---------- Tokens ----------

export type GoogleAccess = { status: "connected"; accessToken: string } | { status: "not_connected" } | { status: "expired" };

/**
 * A working Google access token for this user, refreshing it when needed.
 * Never logs or returns the refresh token.
 */
export async function getGoogleAccess(
  store: DataStore,
  userId: string,
  opts: { env?: Record<string, string | undefined>; fetch?: typeof fetch; now?: Date } = {},
): Promise<GoogleAccess> {
  const env = opts.env ?? process.env;
  const now = opts.now ?? new Date();
  const tokens = await store.getGoogleTokens(userId);
  if (!tokens?.accessToken && !tokens?.refreshToken) return { status: "not_connected" };
  if (tokens.accessToken && tokens.expiresAt && Date.parse(tokens.expiresAt) - now.getTime() > 60_000) {
    return { status: "connected", accessToken: tokens.accessToken };
  }
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!tokens.refreshToken || !clientId || !clientSecret) return { status: "expired" };
  try {
    const res = await (opts.fetch ?? fetch)("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: tokens.refreshToken, client_id: clientId, client_secret: clientSecret }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { status: "expired" };
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return { status: "expired" };
    const expiresAt = new Date(now.getTime() + (data.expires_in ?? 3600) * 1000).toISOString();
    await store.saveGoogleTokens(userId, { accessToken: data.access_token, refreshToken: null, expiresAt });
    return { status: "connected", accessToken: data.access_token };
  } catch {
    return { status: "expired" };
  }
}
