// Each person's own time zone, so "today", habits and greetings follow wherever they are
// (Madrid this week, Atlanta next week) without any setting.
//
// The browser knows its time zone ("America/New_York") and stores it in a small cookie; the server reads it,
// and remembers it in your settings, so places without a browser (the calendar feed, a new device's very
// first page) still use YOUR time zone. APP_TIMEZONE is only a last resort for someone who has never opened the app.

/** The cookie the browser keeps its time zone in. Not personal data: just e.g. "Europe/Madrid". */
export const TZ_COOKIE = "tz";

/** True for real IANA time zone names ("Europe/Madrid", "America/New_York"). */
export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 64 || !/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * The time zone to use: this browser's (cookie), else the one saved in your settings,
 * else APP_TIMEZONE, else the server's own clock.
 */
export function resolveTimeZone(
  cookieValue: string | undefined | null,
  saved: string | null | undefined = null,
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  if (isValidTimeZone(cookieValue)) return cookieValue;
  if (isValidTimeZone(saved)) return saved;
  const fallback = env.APP_TIMEZONE?.trim();
  return isValidTimeZone(fallback) ? fallback : undefined;
}

/** The hour (0–23) right now in a time zone, e.g. for "Good morning" / "Good evening". */
export function hourIn(timeZone: string | undefined, now = new Date()): number {
  if (!timeZone) return now.getHours();
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now);
  return Number(hour) % 24;
}
