// Turns planner items into an .ics file (the "iCalendar" format that Apple Calendar,
// Google Calendar and Outlook all understand). Pure function: no database, easy to test.

import { getCategory, type CategoryId } from "../../categories";
import { addDays, type ISODate } from "../../dates";
import type { PlannerItem } from "../../data/types";

export type IcsOptions = {
  calendarName?: string;
  /** e.g. "Europe/Madrid". Without it, times are "floating" (shown as-is in your calendar's time zone). */
  timeZone?: string;
  /** Add reminders (alarms) to bills, birthdays and appointments. */
  includeAlarms?: boolean;
  now?: Date;
};

// How long an event lasts when it has a start time but no end time.
const DEFAULT_MINUTES: Partial<Record<CategoryId, number>> = { dinner: 120, concert: 180, friends: 120 };

// When to remind you. All-day items: 9:00 the day before. Timed items: 2 hours before.
const ALARM_CATEGORIES = new Set<CategoryId>(["bills", "birthday", "medical", "personal", "dinner", "concert", "trip"]);

export function escapeText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Lines longer than 75 bytes must be split, with each continuation starting with a space. */
export function foldLine(line: string) {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines lose 1 byte to the leading space
    if (bytes + size > limit) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

const compactDate = (date: ISODate) => date.replace(/-/g, "");
const compactTime = (time: string) => `${time.replace(":", "")}00`;

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const fromMinutes = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

function utcStamp(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function eventLines(item: PlannerItem, opts: IcsOptions, stamp: string): string[] {
  const category = getCategory(item.category);
  const tz = opts.timeZone ? `;TZID=${opts.timeZone}` : "";
  const lines = ["BEGIN:VEVENT", `UID:dlh-planner-${item.id}@daily-life-hub`, `DTSTAMP:${stamp}`];

  if (item.startTime) {
    const start = toMinutes(item.startTime);
    let end = item.endTime ? toMinutes(item.endTime) : start + (DEFAULT_MINUTES[item.category] ?? 60);
    let endDate = item.date;
    if (end >= 24 * 60) {
      end -= 24 * 60;
      endDate = addDays(item.date, 1);
    }
    lines.push(`DTSTART${tz}:${compactDate(item.date)}T${compactTime(item.startTime)}`);
    lines.push(`DTEND${tz}:${compactDate(endDate)}T${compactTime(fromMinutes(end))}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${compactDate(item.date)}`);
    lines.push(`DTEND;VALUE=DATE:${compactDate(addDays(item.date, 1))}`);
  }

  lines.push(`SUMMARY:${escapeText(item.done ? `✓ ${item.title}` : item.title)}`);
  if (item.location) lines.push(`LOCATION:${escapeText(item.location)}`);
  const description = [item.notes, `Category: ${category.label}`].filter(Boolean).join("\n\n");
  lines.push(`DESCRIPTION:${escapeText(description)}`);
  lines.push(`CATEGORIES:${escapeText(category.label)}`);
  lines.push("TRANSP:" + (item.startTime ? "OPAQUE" : "TRANSPARENT"));

  if (opts.includeAlarms && !item.done && ALARM_CATEGORIES.has(item.category)) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(item.title)}`,
      `TRIGGER:${item.startTime ? "-PT2H" : "-PT15H"}`,
      "END:VALARM",
    );
  }
  lines.push("END:VEVENT");
  return lines;
}

export function buildIcs(items: PlannerItem[], opts: IcsOptions = {}) {
  const stamp = utcStamp(opts.now ?? new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Daily & Life Hub//Planner//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(opts.calendarName ?? "Daily & Life Hub")}`,
    ...(opts.timeZone ? [`X-WR-TIMEZONE:${opts.timeZone}`] : []),
    // Ask subscribed calendars to check for changes every hour.
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...items.flatMap((item) => eventLines(item, opts, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
