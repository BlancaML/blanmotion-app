// Habit insights for one month: how often each habit was done, your best weekday, perfect days,
// and the longest streak. Plain functions (no database), so the page and the tests share them.
//
// Only days a habit was *scheduled* count (a Mon/Wed/Fri habit isn't "missed" on Tuesday),
// days before you created the habit (or first ticked it off) don't count, and days after today aren't judged yet.

import { addDays, type ISODate } from "./dates";
import type { Habit, HabitLog } from "./data/types";
import { isDueOn } from "./points";

export type HabitMonthStat = {
  habit: Pick<Habit, "id" | "name" | "icon">;
  done: number;
  scheduled: number;
  rate: number | null; // 0–1, or null when nothing was scheduled yet
  longestStreak: number; // scheduled days in a row, this month
};

export type DayStat = { date: ISODate; due: number; done: number; future: boolean };
export type WeekdayStat = { weekday: number; due: number; done: number; rate: number | null };

export type MonthInsights = {
  overall: { done: number; scheduled: number; rate: number | null };
  perfectDays: number;
  habits: HabitMonthStat[];
  days: DayStat[];
  weekdays: WeekdayStat[]; // Monday first
  best: WeekdayStat | null;
  topStreak: HabitMonthStat | null;
};

const pad = (n: number) => String(n).padStart(2, "0");

export function monthDays(year: number, month: number): ISODate[] {
  const count = new Date(year, month, 0).getDate();
  return Array.from({ length: count }, (_, i) => `${year}-${pad(month)}-${pad(i + 1)}`);
}

const rate = (done: number, of: number) => (of > 0 ? done / of : null);

export function habitInsights(input: {
  habits: Pick<Habit, "id" | "name" | "icon" | "daysOfWeek" | "createdAt">[];
  logs: Pick<HabitLog, "habitId" | "date">[];
  year: number;
  month: number;
  today: ISODate;
}): MonthInsights {
  const days = monthDays(input.year, input.month);
  const doneSet = new Set(input.logs.map((l) => `${l.habitId}|${l.date}`));
  const dayStats = new Map<ISODate, DayStat>(days.map((d) => [d, { date: d, due: 0, done: 0, future: d > input.today }]));

  // A habit counts from the day it was created, or from its first check-off if that's earlier (imported history).
  const firstLog = new Map<number, ISODate>();
  for (const l of input.logs) if (!firstLog.has(l.habitId) || l.date < firstLog.get(l.habitId)!) firstLog.set(l.habitId, l.date);

  const habits: HabitMonthStat[] = input.habits.map((h) => {
    const created = h.createdAt.slice(0, 10);
    const first = firstLog.get(h.id);
    const since = first && first < created ? first : created;
    let done = 0;
    let scheduled = 0;
    let run = 0;
    let longest = 0;
    for (const day of days) {
      if (day > input.today || day < since || !isDueOn(h.daysOfWeek, day)) continue;
      const did = doneSet.has(`${h.id}|${day}`);
      const stat = dayStats.get(day)!;
      // Today only counts once it's done (it isn't "missed" until the day is over).
      if (day === input.today && !did) continue;
      scheduled++;
      stat.due++;
      if (did) {
        done++;
        stat.done++;
        run++;
        longest = Math.max(longest, run);
      } else {
        run = 0;
      }
    }
    return { habit: { id: h.id, name: h.name, icon: h.icon }, done, scheduled, rate: rate(done, scheduled), longestStreak: longest };
  });

  const weekdays: WeekdayStat[] = [1, 2, 3, 4, 5, 6, 0].map((weekday) => {
    let due = 0;
    let done = 0;
    for (const s of dayStats.values()) {
      if (new Date(`${s.date}T12:00:00Z`).getUTCDay() !== weekday) continue;
      due += s.due;
      done += s.done;
    }
    return { weekday, due, done, rate: rate(done, due) };
  });

  const totalDone = habits.reduce((n, h) => n + h.done, 0);
  const totalScheduled = habits.reduce((n, h) => n + h.scheduled, 0);
  const ranked = weekdays.filter((w) => w.rate !== null && w.due >= 2);
  const best = ranked.length ? ranked.reduce((a, b) => (b.rate! > a.rate! ? b : a)) : null;
  const topStreak = habits.reduce<HabitMonthStat | null>((a, b) => (b.longestStreak > (a?.longestStreak ?? 0) ? b : a), null);

  return {
    overall: { done: totalDone, scheduled: totalScheduled, rate: rate(totalDone, totalScheduled) },
    perfectDays: [...dayStats.values()].filter((s) => s.due > 0 && s.done === s.due && !s.future).length,
    habits: [...habits].sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.done - a.done),
    days: days.map((d) => dayStats.get(d)!),
    weekdays,
    best,
    topStreak,
  };
}

/** The range of logs a month needs. */
export const monthRange = (year: number, month: number) => {
  const days = monthDays(year, month);
  return { from: days[0], to: addDays(days.at(-1)!, 0) };
};

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const percent = (r: number | null) => (r === null ? "—" : `${Math.round(r * 100)}%`);
