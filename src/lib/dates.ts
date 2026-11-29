// Small date helpers. Dates are stored as plain text "YYYY-MM-DD" strings
// (called "ISO dates") because they are easy to read, sort and compare,
// and they work the same in SQLite and in Postgres (Phase 2).

export type ISODate = string; // e.g. "2026-11-28"

const pad = (n: number) => String(n).padStart(2, "0");

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Today's date as "YYYY-MM-DD", optionally in a specific time zone. */
export function todayISO(timeZone = process.env.APP_TIMEZONE || undefined): ISODate {
  if (!timeZone) return toISODate(new Date());
  // "en-CA" formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function parseISODate(iso: ISODate): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function isValidISODate(value: unknown): value is ISODate {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toISODate(parseISODate(value)) === value;
}

export function addDays(iso: ISODate, days: number): ISODate {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayOf(iso: ISODate): number {
  return parseISODate(iso).getDay();
}

export function daysBetween(from: ISODate, to: ISODate): number {
  const ms = parseISODate(to).getTime() - parseISODate(from).getTime();
  return Math.round(ms / 86_400_000);
}

/** Monday of the week containing `iso`. */
export function startOfWeek(iso: ISODate): ISODate {
  const wd = weekdayOf(iso);
  return addDays(iso, wd === 0 ? -6 : 1 - wd);
}

export function formatLong(iso: ISODate): string {
  return parseISODate(iso).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function formatShort(iso: ISODate): string {
  return parseISODate(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function formatMonth(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });
}

/** A friendly label such as "Today", "Tomorrow", "In 5 days". */
export function relativeDayLabel(iso: ISODate, today: ISODate): string {
  const diff = daysBetween(today, iso);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1) return `In ${diff} days`;
  return `${-diff} days ago`;
}

/**
 * The calendar grid for a month: a list of weeks (Monday first),
 * each week holding 7 ISO dates, or null for padding cells.
 */
export function monthGrid(year: number, month: number): (ISODate | null)[][] {
  const first = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const leading = (first.getDay() + 6) % 7; // Monday = 0
  const cells: (ISODate | null)[] = Array(leading).fill(null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(`${year}-${pad(month)}-${pad(day)}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (ISODate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"]; // Sunday first

/**
 * The month shown on the Planner calendar, from `?month=YYYY-MM` (or the selected day if missing / invalid).
 * Months outside 1–12 are rejected: a "2026-13" would otherwise roll silently into January 2027.
 */
export function parseMonthParam(param: string | undefined, fallback: ISODate): { year: number; month: number } {
  const match = param?.match(/^(\d{4})-(\d{2})$/);
  const year = match ? Number(match[1]) : NaN;
  const month = match ? Number(match[2]) : NaN;
  if (year >= 1970 && year <= 2999 && month >= 1 && month <= 12) return { year, month };
  return { year: Number(fallback.slice(0, 4)), month: Number(fallback.slice(5, 7)) };
}

/** "YYYY-MM" for the month `delta` months away: shiftMonth(2026, 12, 1) → "2027-01", shiftMonth(2026, 1, -1) → "2025-12". */
export function shiftMonth(year: number, month: number, delta: number): string {
  const index = year * 12 + (month - 1) + delta;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}
