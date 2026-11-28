// Habit rules: checking off, points, streaks and the "perfect day" bonus.
// Services receive the `store` as a parameter, so tests can pass in a
// throwaway in-memory database and the real app passes the real one.

import { addDays, type ISODate } from "../dates";
import { PERFECT_DAY_BONUS, computeStreak, isDueOn } from "../points";
import type { DataStore, Habit, NewHabit } from "../data/types";

export type HabitView = Habit & {
  dueToday: boolean;
  doneToday: boolean;
  streak: number;
  last7: { date: ISODate; done: boolean; due: boolean }[];
};

const habitRefKey = (habitId: number, date: ISODate) => `habit:${habitId}:${date}`;
const perfectDayKey = (date: ISODate) => `bonus:perfect-day:${date}`;

export async function getHabitViews(store: DataStore, userId: string, today: ISODate): Promise<HabitView[]> {
  const habits = await store.listHabits(userId);
  const logs = await store.listHabitLogs(userId, { from: addDays(today, -366), to: today });

  const datesByHabit = new Map<number, Set<ISODate>>();
  for (const log of logs) {
    if (!datesByHabit.has(log.habitId)) datesByHabit.set(log.habitId, new Set());
    datesByHabit.get(log.habitId)!.add(log.date);
  }

  return habits.map((habit) => {
    const done = datesByHabit.get(habit.id) ?? new Set<ISODate>();
    const last7 = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      return { date, done: done.has(date), due: isDueOn(habit.daysOfWeek, date) };
    });
    return {
      ...habit,
      dueToday: isDueOn(habit.daysOfWeek, today),
      doneToday: done.has(today),
      streak: computeStreak(done, habit.daysOfWeek, today),
      last7,
    };
  });
}

/**
 * Mark a habit done (or not done) for a date.
 * Returns how many points changed (+ when completing, − when un-completing).
 */
export async function setHabitDone(
  store: DataStore,
  userId: string,
  habitId: number,
  date: ISODate,
  done: boolean,
): Promise<{ pointsChange: number }> {
  const habit = await store.getHabit(userId, habitId);
  if (!habit) throw new Error("Habit not found");

  const before = await store.sumPoints(userId);

  if (done) {
    const created = await store.addHabitLog(userId, habitId, date);
    if (created) {
      await store.addPoints(userId, {
        source: "habit",
        refKey: habitRefKey(habitId, date),
        points: habit.points,
        description: `${habit.icon} ${habit.name}`,
        date,
      });
    }
  } else {
    const removed = await store.removeHabitLog(userId, habitId, date);
    if (removed) await store.removePoints(userId, habitRefKey(habitId, date));
  }

  await syncPerfectDayBonus(store, userId, date);
  const after = await store.sumPoints(userId);
  return { pointsChange: after - before };
}

/** Give (or take back) the bonus for finishing every habit that's due on `date`. */
async function syncPerfectDayBonus(store: DataStore, userId: string, date: ISODate) {
  const habits = await store.listHabits(userId);
  const due = habits.filter((h) => isDueOn(h.daysOfWeek, date));
  const logs = await store.listHabitLogs(userId, { from: date, to: date });
  const doneIds = new Set(logs.map((l) => l.habitId));
  const allDone = due.length > 0 && due.every((h) => doneIds.has(h.id));

  if (allDone) {
    await store.addPoints(userId, {
      source: "bonus",
      refKey: perfectDayKey(date),
      points: PERFECT_DAY_BONUS,
      description: "🌟 Perfect day bonus",
      date,
    });
  } else {
    await store.removePoints(userId, perfectDayKey(date));
  }
}

const EMOJI_FALLBACK = "✅";

/** Check a "new habit" form and turn it into clean data, or explain what's wrong. */
export function validateNewHabit(input: {
  name?: unknown;
  icon?: unknown;
  target?: unknown;
  points?: unknown;
  days?: unknown[];
}): { ok: true; value: NewHabit } | { ok: false; error: string } {
  const name = String(input.name ?? "").trim();
  if (!name) return { ok: false, error: "Please give your habit a name." };
  if (name.length > 60) return { ok: false, error: "Habit names can be at most 60 characters." };

  const points = Number(input.points ?? 10);
  if (!Number.isInteger(points) || points < 1 || points > 50) {
    return { ok: false, error: "Points must be a whole number between 1 and 50." };
  }

  const days = (input.days ?? []).map(String).filter((d) => /^[0-6]$/.test(d));
  if (days.length === 0) return { ok: false, error: "Pick at least one day of the week." };

  const icon = String(input.icon ?? "").trim().slice(0, 4) || EMOJI_FALLBACK;
  const target = String(input.target ?? "").trim().slice(0, 60) || null;

  return {
    ok: true,
    value: { name, icon, target, points, daysOfWeek: [...new Set(days)].sort().join("") },
  };
}
