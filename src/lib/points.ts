// The "rules of the game" for points, streaks and rewards.
// These are plain functions with no database access, so they are easy to test.

import { addDays, weekdayOf, type ISODate } from "./dates";

/** Points for finishing any planner item (appointment, bill, etc.). */
export const PLANNER_ITEM_POINTS = 5;

/** Bonus when every habit that is due today has been completed. */
export const PERFECT_DAY_BONUS = 20;

/** Is a habit scheduled on this date? `daysOfWeek` is e.g. "12345" (Mon–Fri). */
export function isDueOn(daysOfWeek: string, date: ISODate): boolean {
  return daysOfWeek.includes(String(weekdayOf(date)));
}

/**
 * Current streak = how many scheduled days in a row the habit was done,
 * counting back from today. Days the habit isn't scheduled are skipped.
 * If today isn't done *yet*, the streak isn't broken — it just doesn't include today.
 */
export function computeStreak(
  doneDates: Iterable<ISODate>,
  daysOfWeek: string,
  today: ISODate,
): number {
  const done = new Set(doneDates);
  let streak = 0;
  for (let i = 0; i < 366; i++) {
    const day = addDays(today, -i);
    if (!isDueOn(daysOfWeek, day)) continue;
    if (done.has(day)) streak++;
    else if (i === 0) continue; // today not done yet: streak still alive
    else break;
  }
  return streak;
}

export type Level = { name: string; icon: string; minPoints: number };

export const LEVELS: Level[] = [
  { name: "Seedling", icon: "🌱", minPoints: 0 },
  { name: "Sprout", icon: "🌿", minPoints: 200 },
  { name: "Bloom", icon: "🌸", minPoints: 500 },
  { name: "Tree", icon: "🌳", minPoints: 1000 },
  { name: "Forest", icon: "🌲", minPoints: 2000 },
];

export type Reward = { name: string; icon: string; cost: number };

/** Little treats you "unlock" as your lifetime points grow. */
export const REWARDS: Reward[] = [
  { name: "Fancy coffee", icon: "☕", cost: 200 },
  { name: "Movie night", icon: "🎬", cost: 450 },
  { name: "A new book", icon: "📖", cost: 800 },
  { name: "Spa afternoon", icon: "💆", cost: 1300 },
  { name: "Weekend day trip", icon: "🚆", cost: 2000 },
];

export function getLevel(totalPoints: number) {
  let index = 0;
  LEVELS.forEach((lvl, i) => {
    if (totalPoints >= lvl.minPoints) index = i;
  });
  const current = LEVELS[index];
  const next = LEVELS[index + 1] ?? null;
  const progress = next
    ? (totalPoints - current.minPoints) / (next.minPoints - current.minPoints)
    : 1;
  return { current, next, progress: Math.max(0, Math.min(1, progress)) };
}

export function getRewards(totalPoints: number) {
  return REWARDS.map((r) => ({ ...r, unlocked: totalPoints >= r.cost }));
}
