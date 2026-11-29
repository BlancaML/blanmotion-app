// Everything the Today page needs, plus first-time setup for new users.

import { addDays, startOfWeek, type ISODate } from "../dates";
import { getLevel, getRewards } from "../points";
import { DEFAULT_HABITS, DEFAULT_RECOMMENDATIONS } from "../data/defaults";
import type { DataStore, Mood, PlannerItem, Quote } from "../data/types";

/** Give a brand-new user the starter habits and weekly ideas (runs once per user). */
export async function ensureUserSetup(store: DataStore, userId: string) {
  const habits = await store.listHabits(userId, { includeArchived: true });
  if (habits.length === 0) {
    for (const h of DEFAULT_HABITS) await store.insertHabit(userId, h);
  }
  const recs = await store.listRecommendations(userId);
  if (recs.length === 0) {
    await store.insertRecommendations(userId, DEFAULT_RECOMMENDATIONS);
    return;
  }
  // Ideas added in newer versions (e.g. outdoor & cultural places) for people who already have the older set.
  const known = new Set(recs.map((r) => `${r.kind}|${r.title.toLowerCase()}`));
  const missing = DEFAULT_RECOMMENDATIONS.filter((r) => r.kind !== "meal" && !known.has(`${r.kind}|${r.title.toLowerCase()}`));
  if (missing.length) await store.insertRecommendations(userId, missing.map((r) => ({ ...r, shown: false })));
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

/** One line in "Coming up". A trip or hike that fills several days in a row is shown once, with its last day. */
export type ComingUpItem = PlannerItem & { untilDate: ISODate | null };

/**
 * Everything on the calendar in the next `days` days (every category, not yet done), soonest first.
 * Events that repeat on back-to-back days with the same title (e.g. "Trip: Lisbon" for 4 days) are merged into one line.
 */
export async function getComingUp(store: DataStore, userId: string, today: ISODate, days = 14): Promise<ComingUpItem[]> {
  const items = await store.listPlannerItems(userId, { from: today, to: addDays(today, days), done: false });
  const out: ComingUpItem[] = [];
  const open = new Map<string, ComingUpItem>();
  for (const item of items) {
    const key = `${item.category}|${item.title.toLowerCase()}`;
    const run = open.get(key);
    if (run && addDays(run.untilDate ?? run.date, 1) === item.date) {
      run.untilDate = item.date;
      continue;
    }
    const entry: ComingUpItem = { ...item, untilDate: null };
    open.set(key, entry);
    out.push(entry);
  }
  return out;
}
