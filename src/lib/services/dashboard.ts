// Everything the Today page needs, plus first-time setup for new users.

import { addDays, startOfWeek, type ISODate } from "../dates";
import { getLevel, getRewards } from "../points";
import { DEFAULT_HABITS, DEFAULT_RECOMMENDATIONS } from "../data/defaults";
import type { DataStore, Mood, Quote } from "../data/types";

/** Give a brand-new user the starter habits and weekly ideas (runs once per user). */
export async function ensureUserSetup(store: DataStore, userId: string) {
  const habits = await store.listHabits(userId, { includeArchived: true });
  if (habits.length === 0) {
    for (const h of DEFAULT_HABITS) await store.insertHabit(userId, h);
  }
  const recs = await store.listRecommendations(userId);
  if (recs.length === 0) {
    await store.insertRecommendations(userId, DEFAULT_RECOMMENDATIONS);
  }
}

export async function getPointsSummary(store: DataStore, userId: string, today: ISODate) {
  const [total, todayPoints, weekPoints, recent] = await Promise.all([
    store.sumPoints(userId),
    store.sumPoints(userId, { from: today, to: today }),
    store.sumPoints(userId, { from: startOfWeek(today), to: today }),
    store.listPoints(userId, { limit: 8 }),
  ]);
  return {
    total,
    today: todayPoints,
    thisWeek: weekPoints,
    level: getLevel(total),
    rewards: getRewards(total),
    recent,
  };
}

export const MOODS: { id: Mood; label: string; icon: string }[] = [
  { id: "calm", label: "Calm", icon: "😌" },
  { id: "energized", label: "Energized", icon: "⚡" },
  { id: "focused", label: "Focused", icon: "🎯" },
  { id: "gentle", label: "Tough day", icon: "🫶" },
];

export function isMood(value: unknown): value is Mood {
  return MOODS.some((m) => m.id === value);
}

/** Same quote all day, a different one tomorrow. Optionally filtered by mood. */
export function pickQuote(quotes: Quote[], date: ISODate, mood?: Mood): Quote | null {
  const pool = mood ? quotes.filter((q) => q.mood === mood) : quotes;
  if (pool.length === 0) return null;
  const seed = [...date].reduce((sum, ch) => sum * 31 + ch.charCodeAt(0), 7);
  return pool[Math.abs(seed) % pool.length];
}

/** Birthdays and bills coming up in the next `days` days. */
export async function getUpcomingReminders(store: DataStore, userId: string, today: ISODate, days = 14) {
  const items = await store.listPlannerItems(userId, { from: today, to: addDays(today, days), done: false });
  return items.filter((i) => i.category === "birthday" || i.category === "bills");
}
