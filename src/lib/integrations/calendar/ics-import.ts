// Reading Apple iCloud / other calendar links (.ics / webcal://) into planner events.
//
// Supported: all-day and timed events, time zones (UTC "Z" and TZID=…), multi-day all-day events,
// repeating events (RRULE: daily / weekly with BYDAY / monthly / yearly, INTERVAL, COUNT, UNTIL),
// skipped repeats (EXDATE), moved repeats (RECURRENCE-ID) and cancelled events.
// Not supported (rare in personal calendars): complex rules like "the 2nd Tuesday of the month".

import type { CategoryId } from "../../categories";
import type { ExternalEvent } from "../../data/types";
import { addDays, type ISODate } from "../../dates";

// ---------- Time zones ----------

/** Fallback only: callers pass the person's own time zone (see lib/timezone.ts). */
export const appTimeZone = () => process.env.APP_TIMEZONE || Intl.DateTimeFormat().resolvedOptions().timeZone;

const pad = (n: number) => String(n).padStart(2, "0");

/** A moment in time → the date and time shown on a wall clock in `timeZone`. */
export function toZoned(instant: Date, timeZone: string): { date: ISODate; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(instant)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** "10:00 on 30 Nov in Europe/Madrid" → the real moment in time. */
function fromZoned(y: number, mo: number, d: number, h: number, mi: number, timeZone: string): Date {
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let guess = wall;
  // Two rounds are enough to settle on the right offset, even around daylight-saving changes.
  for (let i = 0; i < 2; i++) {
    const shown = toZoned(new Date(guess), timeZone);
    const [sy, sm, sd] = shown.date.split("-").map(Number);
    const [sh, smi] = shown.time.split(":").map(Number);
    guess += wall - Date.UTC(sy, sm - 1, sd, sh, smi);
  }
  return new Date(guess);
}

const isValidZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

// ---------- Parsing ----------

type Prop = { value: string; params: Record<string, string> };
type RawEvent = Record<string, Prop[]>;

function unfold(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "");
}

export function unescapeText(value: string) {
  return value.replace(/\\([\\;,nN])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c));
}

function parseLine(line: string): { name: string; prop: Prop } | null {
  // NAME;PARAM=VALUE;PARAM="quoted:value":VALUE
  let i = 0;
  let inQuotes = false;
  for (; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ":" && !inQuotes) break;
  }
  if (i >= line.length) return null;
  const [name, ...rawParams] = line.slice(0, i).split(";");
  const params: Record<string, string> = {};
  for (const p of rawParams) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name: name.toUpperCase(), prop: { value: line.slice(i + 1), params } };
}

function readEvents(text: string): RawEvent[] {
  const events: RawEvent[] = [];
  let current: RawEvent | null = null;
  let depth = 0; // ignore VALARM etc. inside an event
  for (const line of unfold(text).split("\n")) {
    if (!line) continue;
    const parsed = parseLine(line);
    if (!parsed) continue;
    const { name, prop } = parsed;
    if (name === "BEGIN") {
      if (prop.value.toUpperCase() === "VEVENT" && !current) {
        current = {};
        depth = 0;
      } else if (current) depth++;
      continue;
    }
    if (name === "END") {
      if (current && depth > 0) depth--;
      else if (current && prop.value.toUpperCase() === "VEVENT") {
        events.push(current);
        current = null;
      }
      continue;
    }
    if (current && depth === 0) (current[name] ??= []).push(prop);
  }
  return events;
}

export type When = { allDay: true; date: ISODate } | { allDay: false; instant: Date } | { allDay: false; floating: { date: ISODate; time: string } };

function parseWhen(prop: Prop | undefined): When | null {
  if (!prop) return null;
  const v = prop.value.trim();
  const dateOnly = v.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnly || prop.params.VALUE === "DATE") {
    const m = dateOnly ?? v.match(/^(\d{4})(\d{2})(\d{2})/);
    return m ? { allDay: true, date: `${m[1]}-${m[2]}-${m[3]}` } : null;
  }
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return null;
  const [y, mo, d, h, mi] = [m[1], m[2], m[3], m[4], m[5]].map(Number);
  if (m[7] === "Z") return { allDay: false, instant: new Date(Date.UTC(y, mo - 1, d, h, mi)) };
  const tz = prop.params.TZID;
  if (tz && isValidZone(tz)) return { allDay: false, instant: fromZoned(y, mo, d, h, mi, tz) };
  return { allDay: false, floating: { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` } };
}

/** "PT1H30M" → 90, "P1D" → 1440 */
function durationMinutes(value: string | undefined): number | null {
  const m = value?.match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/);
  if (!m) return null;
  const [w, d, h, mi] = [m[1], m[2], m[3], m[4]].map((x) => Number(x ?? 0));
  return ((w * 7 + d) * 24 + h) * 60 + mi;
}

const shiftMinutes = (when: When, minutes: number): When => {
  if (when.allDay) return { allDay: true, date: addDays(when.date, Math.round(minutes / 1440)) };
  if ("instant" in when) return { allDay: false, instant: new Date(when.instant.getTime() + minutes * 60_000) };
  const [h, mi] = when.floating.time.split(":").map(Number);
  const total = h * 60 + mi + minutes;
  const days = Math.floor(total / 1440);
  const rest = ((total % 1440) + 1440) % 1440;
  return { allDay: false, floating: { date: addDays(when.floating.date, days), time: `${pad(Math.floor(rest / 60))}:${pad(rest % 60)}` } };
};

/** Move a start/end by whole days, keeping the same wall-clock time in its own zone (so 10:00 stays 10:00 after a clock change). */
function shiftDaysInZone(when: When, days: number, zone: string): When {
  if (when.allDay || !("instant" in when)) return shiftMinutes(when, days * 1440);
  const wall = toZoned(when.instant, zone);
  const [y, mo, d] = addDays(wall.date, days).split("-").map(Number);
  const [h, mi] = wall.time.split(":").map(Number);
  return { allDay: false, instant: fromZoned(y, mo, d, h, mi, zone) };
}

const local = (when: When, timeZone: string): { date: ISODate; time: string | null } =>
  when.allDay ? { date: when.date, time: null } : "instant" in when ? toZoned(when.instant, timeZone) : when.floating;

// ---------- Repeats ----------

const WEEKDAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

function parseRule(value: string | undefined) {
  if (!value) return null;
  const parts = Object.fromEntries(value.split(";").map((p) => p.split("=") as [string, string]));
  const freq = parts.FREQ;
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(freq)) return null;
  const until = parts.UNTIL ? parseWhen({ value: parts.UNTIL, params: {} }) : null;
  return {
    freq,
    interval: Math.max(1, Number(parts.INTERVAL ?? 1) || 1),
    count: parts.COUNT ? Number(parts.COUNT) : null,
    untilDate: until ? (until.allDay ? until.date : "instant" in until ? until.instant.toISOString().slice(0, 10) : until.floating.date) : null,
    byDay: parts.BYDAY ? parts.BYDAY.split(",").map((d) => WEEKDAY_CODES.indexOf(d.slice(-2))).filter((d) => d >= 0) : [],
  };
}

const dayOfWeek = (iso: ISODate) => new Date(`${iso}T00:00:00Z`).getUTCDay();

function addMonths(iso: ISODate, months: number): ISODate | null {
  const [y, m, d] = iso.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const candidate = `${ny}-${pad(nm)}-${pad(d)}`;
  return new Date(`${candidate}T00:00:00Z`).getUTCDate() === d ? candidate : null; // skip e.g. 31 Feb
}

/** The start dates (in the event's own calendar) of every repeat up to `to`. */
function occurrenceDates(startDate: ISODate, rule: NonNullable<ReturnType<typeof parseRule>>, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  const limit = rule.untilDate && rule.untilDate < to ? rule.untilDate : to;
  const push = (d: ISODate) => {
    if (d >= startDate && d <= limit && (rule.count === null || out.length < rule.count)) out.push(d);
  };
  for (let n = 0; n < 2000 && (rule.count === null || out.length < rule.count); n++) {
    if (rule.freq === "DAILY") {
      const d = addDays(startDate, n * rule.interval);
      if (d > limit) break;
      push(d);
    } else if (rule.freq === "WEEKLY") {
      const weekStart = addDays(startDate, n * 7 * rule.interval - dayOfWeek(startDate));
      if (weekStart > limit) break;
      const days = rule.byDay.length ? [...rule.byDay].sort() : [dayOfWeek(startDate)];
      for (const wd of days) push(addDays(weekStart, wd));
    } else {
      const d = addMonths(startDate, n * rule.interval * (rule.freq === "YEARLY" ? 12 : 1));
      if (d && d > limit) break;
      if (d) push(d);
    }
  }
  return out;
}

// ---------- Events → planner ----------

const guessCategory = (title: string): CategoryId => {
  const t = title.toLowerCase();
  if (/birthday|cumplea|anniversaire|aniversário|geburtstag/.test(t)) return "birthday";
  if (/doctor|dentist|physio|médico|medico|clinic|hospital/.test(t)) return "medical";
  if (/flight|vuelo|trip|hotel|train/.test(t)) return "trip";
  if (/concert|gig|concierto/.test(t)) return "concert";
  if (/dinner|cena|restaurant/.test(t)) return "dinner";
  return "personal";
};

export const MAX_DAYS_PER_EVENT = 31;

export function eventsToPlanner(
  items: {
    uid: string;
    title: string;
    start: When;
    end: When | null;
    location: string | null;
    notes: string | null;
    category?: CategoryId;
  }[],
  range: { from: ISODate; to: ISODate },
  timeZone: string,
): ExternalEvent[] {
  const out: ExternalEvent[] = [];
  for (const it of items) {
    const start = local(it.start, timeZone);
    const end = it.end ? local(it.end, timeZone) : null;
    const base = {
      title: it.title.slice(0, 100) || "(No title)",
      category: it.category ?? guessCategory(it.title),
      location: it.location?.slice(0, 100) || null,
      notes: it.notes?.slice(0, 500) || null,
    };
    if (it.start.allDay) {
      // All-day end dates are exclusive: an event on the 3rd ends on the 4th.
      const days = end ? Math.min(Math.max(1, Math.round((Date.parse(end.date) - Date.parse(start.date)) / 86_400_000)), MAX_DAYS_PER_EVENT) : 1;
      for (let i = 0; i < days; i++) {
        const date = addDays(start.date, i);
        if (date < range.from || date > range.to) continue;
        out.push({ ...base, title: days > 1 ? `${base.title} (day ${i + 1}/${days})`.slice(0, 100) : base.title, uid: `${it.uid}|${date}`, date, startTime: null, endTime: null });
      }
    } else {
      if (start.date < range.from || start.date > range.to) continue;
      out.push({
        ...base,
        uid: `${it.uid}|${start.date}T${start.time}`,
        date: start.date,
        startTime: start.time,
        endTime: end && end.date === start.date && end.time && end.time > start.time! ? end.time : null,
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
}

/** Read a whole .ics file into planner events between `from` and `to`. */
export function parseIcsEvents(text: string, range: { from: ISODate; to: ISODate }, timeZone = appTimeZone()): ExternalEvent[] {
  const raw = readEvents(text);
  const first = (e: RawEvent, name: string) => e[name]?.[0];
  const textOf = (e: RawEvent, name: string) => {
    const v = first(e, name)?.value;
    return v ? unescapeText(v).trim() : null;
  };

  // Moved / changed repeats: "UID + original date" → replaced by their own event.
  const moved = new Set<string>();
  for (const e of raw) {
    const rid = parseWhen(first(e, "RECURRENCE-ID"));
    const uid = textOf(e, "UID");
    if (rid && uid) moved.add(`${uid}|${local(rid, timeZone).date}`);
  }

  const items: Parameters<typeof eventsToPlanner>[0] = [];
  for (const e of raw) {
    if (textOf(e, "STATUS")?.toUpperCase() === "CANCELLED") continue;
    const start = parseWhen(first(e, "DTSTART"));
    if (!start) continue;
    const uid = textOf(e, "UID") ?? `${textOf(e, "SUMMARY")}-${first(e, "DTSTART")?.value}`;
    const endProp = parseWhen(first(e, "DTEND"));
    const minutes = endProp ? null : durationMinutes(first(e, "DURATION")?.value);
    const end = endProp ?? (minutes !== null ? shiftMinutes(start, minutes) : null);
    const common = { title: textOf(e, "SUMMARY") ?? "", location: textOf(e, "LOCATION"), notes: textOf(e, "DESCRIPTION") };

    const rule = parseRule(first(e, "RRULE")?.value);
    if (!rule || first(e, "RECURRENCE-ID")) {
      items.push({ uid, start, end, ...common });
      continue;
    }

    // Repeating event: one entry per occurrence, minus EXDATEs and moved ones.
    const excluded = new Set((e.EXDATE ?? []).flatMap((p) => p.value.split(",").map((v) => parseWhen({ value: v, params: p.params }))).filter(Boolean).map((w) => local(w!, timeZone).date));
    const startDate = start.allDay ? start.date : "instant" in start ? null : start.floating.date;
    // Repeats step through the calendar days of the event's own time zone.
    const tzid = first(e, "DTSTART")?.params.TZID;
    const ownZone = tzid && isValidZone(tzid) ? tzid : "UTC";
    const anchor = startDate ?? toZoned((start as { instant: Date }).instant, ownZone).date;
    for (const day of occurrenceDates(anchor, rule, addDays(range.to, 1))) {
      const shiftDays = Math.round((Date.parse(day) - Date.parse(anchor)) / 86_400_000);
      const occStart = shiftDaysInZone(start, shiftDays, ownZone);
      const occDate = local(occStart, timeZone).date;
      if (excluded.has(occDate) || moved.has(`${uid}|${occDate}`)) continue;
      const occEnd = end ? shiftDaysInZone(end, shiftDays, ownZone) : null;
      items.push({ uid, start: occStart, end: occEnd, ...common });
    }
  }
  return eventsToPlanner(items, range, timeZone);
}

// ---------- Safe fetching ----------

const PRIVATE_HOST =
  /^(localhost|.*\.localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[?::1\]?|\[?f[cd][0-9a-f]{2}:.*|\[?fe80:.*)$/i;

/**
 * Checks a calendar address before the server fetches it: https only (webcal:// is turned into https://),
 * no passwords in the link, and never an address inside your own network.
 */
export function normaliseCalendarUrl(input: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = input.trim().replace(/^webcals?:\/\//i, "https://");
  if (!trimmed) return { ok: false, error: "Paste the calendar's link (it starts with webcal:// or https://)." };
  if (trimmed.length > 1000) return { ok: false, error: "That link is too long." };
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: "That doesn't look like a link. It should start with webcal:// or https://." };
  }
  if (url.protocol !== "https:") return { ok: false, error: "Only secure links (https:// or webcal://) are supported." };
  if (url.username || url.password) return { ok: false, error: "Links with a password inside aren't supported." };
  if (PRIVATE_HOST.test(url.hostname)) return { ok: false, error: "That address points inside a private network." };
  return { ok: true, url: url.toString() };
}

export class CalendarFetchError extends Error {}

/** Download a calendar file (max 5 MB, 20 s), checking every redirect too. */
export async function fetchIcs(address: string, doFetch: typeof fetch = fetch): Promise<string> {
  let current = address;
  for (let hop = 0; hop < 4; hop++) {
    const checked = normaliseCalendarUrl(current);
    if (!checked.ok) throw new CalendarFetchError(checked.error);
    let res: Response;
    try {
      res = await doFetch(checked.url, {
        redirect: "manual",
        headers: { Accept: "text/calendar, text/plain;q=0.9, */*;q=0.1" },
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new CalendarFetchError("Couldn't reach that calendar. Check the link and your connection.");
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, checked.url).toString();
      continue;
    }
    if (res.status === 404 || res.status === 410) throw new CalendarFetchError("That calendar link no longer works (not found).");
    if (res.status === 401 || res.status === 403) throw new CalendarFetchError("That calendar is private. Make it public (or share it) and copy the link again.");
    if (!res.ok) throw new CalendarFetchError("The calendar's server didn't answer properly. Try again later.");
    const text = await res.text();
    if (text.length > 5_000_000) throw new CalendarFetchError("That calendar is too big to import (over 5 MB).");
    if (!text.includes("BEGIN:VCALENDAR")) throw new CalendarFetchError("That link isn't a calendar (.ics) file.");
    return text;
  }
  throw new CalendarFetchError("That calendar link redirects too many times.");
}
