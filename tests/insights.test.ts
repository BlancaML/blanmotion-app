// Habit insights: monthly done rate, perfect days, best weekday, streaks.

import { describe, expect, it } from "vitest";
import { habitInsights, monthDays, percent } from "@/lib/insights";

const habit = (id: number, daysOfWeek: string, createdAt = "2026-01-01T00:00:00Z") => ({ id, name: `H${id}`, icon: "✅", daysOfWeek, createdAt });
const log = (habitId: number, date: string) => ({ habitId, date });

describe("habit insights", () => {
  it("knows how many days a month has", () => {
    expect(monthDays(2026, 2)).toHaveLength(28);
    expect(monthDays(2028, 2)).toHaveLength(29);
    expect(monthDays(2026, 11).at(-1)).toBe("2026-11-30");
  });

  it("counts only scheduled days up to today, and today only once it's done", () => {
    // November 2026: the 1st is a Sunday. Today = Thu 5 Nov.
    const daily = habit(1, "0123456");
    const weekdays = habit(2, "12345");
    const logs = [log(1, "2026-11-01"), log(1, "2026-11-02"), log(1, "2026-11-03"), log(2, "2026-11-02"), log(2, "2026-11-03"), log(2, "2026-11-04")];
    const ins = habitInsights({ habits: [daily, weekdays], logs, year: 2026, month: 11, today: "2026-11-05" });
    const [a, b] = [ins.habits.find((h) => h.habit.id === 1)!, ins.habits.find((h) => h.habit.id === 2)!];
    // Daily: 1–4 Nov scheduled (today not done yet → not counted), done 1–3.
    expect([a.done, a.scheduled, a.longestStreak]).toEqual([3, 4, 3]);
    // Weekdays: Mon 2 – Wed 4 (Sunday 1 is a day off), all done.
    expect([b.done, b.scheduled, b.rate]).toEqual([3, 3, 1]);
    expect(ins.overall).toEqual({ done: 6, scheduled: 7, rate: 6 / 7 });
    // Perfect days: 2nd and 3rd (both done); 1st (daily only, done) too. 4th: daily missed.
    expect(ins.perfectDays).toBe(3);
    expect(ins.days.find((d) => d.date === "2026-11-20")).toMatchObject({ future: true, due: 0 });
  });

  it("ignores days before a habit existed", () => {
    const ins = habitInsights({ habits: [habit(1, "0123456", "2026-11-10T09:00:00Z")], logs: [log(1, "2026-11-10")], year: 2026, month: 11, today: "2026-11-12" });
    // Created on the 10th: the 10th (done) and 11th (missed) count; the 12th is today, not done yet.
    expect(ins.habits[0]).toMatchObject({ done: 1, scheduled: 2 });
  });

  it("counts from the first check-off when that's before the habit's creation date (imported history)", () => {
    const ins = habitInsights({ habits: [habit(1, "0123456", "2026-11-20T09:00:00Z")], logs: [log(1, "2026-11-18"), log(1, "2026-11-19")], year: 2026, month: 11, today: "2026-11-21" });
    // 18, 19 done; 20 missed; 21 is today (not done yet).
    expect(ins.habits[0]).toMatchObject({ done: 2, scheduled: 3 });
  });

  it("finds the best weekday and the longest streak", () => {
    const daily = habit(1, "0123456");
    // Every Tuesday and Wednesday of November done, nothing else.
    const logs = monthDays(2026, 11)
      .filter((d) => [2, 3].includes(new Date(`${d}T12:00:00Z`).getUTCDay()))
      .map((d) => log(1, d));
    const ins = habitInsights({ habits: [daily], logs, year: 2026, month: 11, today: "2026-11-30" });
    expect(ins.best?.weekday).toBe(2); // Tuesday (first of the two at 100%)
    expect(ins.weekdays.map((w) => w.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]); // Monday first
    expect(ins.topStreak?.longestStreak).toBe(2);
    // 8 Tuesdays/Wednesdays done out of 29 days (today, Monday 30th, isn't done yet so isn't counted).
    expect(ins.overall).toMatchObject({ done: 8, scheduled: 29 });
    expect(percent(ins.overall.rate)).toBe("28%");
  });

  it("a month with nothing scheduled yet has no rate", () => {
    const ins = habitInsights({ habits: [], logs: [], year: 2026, month: 12, today: "2026-11-30" });
    expect(ins.overall.rate).toBeNull();
    expect(ins.best).toBeNull();
    expect(percent(null)).toBe("—");
  });
});
