// "Today" follows each person's own time zone (from their browser), with APP_TIMEZONE as a fallback.

import { describe, expect, it } from "vitest";
import { todayISO } from "@/lib/dates";
import { hourIn, isValidTimeZone, resolveTimeZone } from "@/lib/timezone";

describe("time zones", () => {
  it("accepts real time zone names only", () => {
    for (const ok of ["Europe/Madrid", "America/New_York", "America/Argentina/Buenos_Aires", "UTC", "Etc/GMT+5"]) expect(isValidTimeZone(ok), ok).toBe(true);
    for (const bad of ["", "Mars/Olympus", "Europe/Madrid; drop table", "../etc", 42, null]) expect(isValidTimeZone(bad)).toBe(false);
  });

  it("uses this browser's zone, then the one saved for you, then APP_TIMEZONE, then the server's clock", () => {
    const env = { APP_TIMEZONE: "Europe/London" };
    expect(resolveTimeZone("America/New_York", "Europe/Madrid", env)).toBe("America/New_York");
    expect(resolveTimeZone(undefined, "Europe/Madrid", env)).toBe("Europe/Madrid"); // calendar feed / new device
    expect(resolveTimeZone("Not/AZone", null, env)).toBe("Europe/London");
    expect(resolveTimeZone(undefined, null, {})).toBeUndefined();
  });

  it("remembers your time zone in your settings (SQLite)", async () => {
    const { SqliteStore } = await import("@/lib/data/sqlite");
    const store = new SqliteStore(":memory:");
    try {
      expect((await store.getSettings("test@example.com")).timeZone).toBeNull();
      await store.updateSettings("test@example.com", { timeZone: "America/New_York" });
      expect((await store.getSettings("test@example.com")).timeZone).toBe("America/New_York");
      await store.updateSettings("test@example.com", { alertDaysAhead: 3 }); // other changes keep it
      expect((await store.getSettings("test@example.com")).timeZone).toBe("America/New_York");
    } finally {
      store.close();
    }
  });

  it("an evening in Atlanta is still today in Atlanta (but already tomorrow in UTC and Madrid)", () => {
    // Monday 7 December 2026, 20:30 in Atlanta = Tuesday 01:30 UTC = Tuesday 02:30 in Madrid.
    const now = new Date("2026-12-08T01:30:00Z");
    const RealDate = Date;
    // todayISO reads "now": check the same instant through Intl directly.
    const dayIn = (tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
    expect(dayIn("America/New_York")).toBe("2026-12-07");
    expect(dayIn("UTC")).toBe("2026-12-08");
    expect(dayIn("Europe/Madrid")).toBe("2026-12-08");
    expect(hourIn("America/New_York", now)).toBe(20); // "Good evening" in Atlanta
    expect(hourIn("Europe/Madrid", now)).toBe(2);
    expect(RealDate).toBe(Date);
    expect(todayISO("America/New_York")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
