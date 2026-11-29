// Weekly recommendations: this week's picks, favourites, and shuffling.

import { addDays, weekdayOf, type ISODate } from "../dates";
import type { DataStore, Recommendation, RecommendationKind } from "../data/types";

export const PICKS_PER_KIND = 3;

export const KIND_INFO: Record<RecommendationKind, { label: string; icon: string }> = {
  meal: { label: "Meals for the week", icon: "🍽️" },
  book: { label: "Reading", icon: "📚" },
  place: { label: "Places, trips & outdoors", icon: "🧭" },
};

export async function getWeeklyPicks(store: DataStore, userId: string) {
  const all = await store.listRecommendations(userId);
  const byKind = (kind: RecommendationKind) => all.filter((r) => r.kind === kind && r.shown);
  return {
    meal: byKind("meal"),
    book: byKind("book"),
    place: byKind("place"),
    favorites: all.filter((r) => r.favorite),
  };
}

/**
 * Replace this week's picks for one kind with the ideas you've seen least recently.
 * Returns the new picks.
 */
export async function shufflePicks(
  store: DataStore,
  userId: string,
  kind: RecommendationKind,
  now = new Date(),
): Promise<Recommendation[]> {
  const all = await store.listRecommendations(userId, kind);
  const current = all.filter((r) => r.shown);
  // Least recently shown first; never-shown ideas come first of all.
  const candidates = all
    .filter((r) => !r.shown)
    .sort((a, b) => (a.lastShownAt ?? "").localeCompare(b.lastShownAt ?? "") || a.id - b.id);

  const next = candidates.slice(0, PICKS_PER_KIND);
  // If there aren't enough new ideas, keep some of the current ones.
  for (const r of current) {
    if (next.length >= PICKS_PER_KIND) break;
    next.push(r);
  }

  const nextIds = new Set(next.map((r) => r.id));
  const stamp = now.toISOString();
  for (const r of current) {
    if (!nextIds.has(r.id)) await store.updateRecommendation(userId, r.id, { shown: false });
  }
  for (const r of next) {
    await store.updateRecommendation(userId, r.id, { shown: true, lastShownAt: stamp });
  }
  return next;
}

export async function toggleFavorite(store: DataStore, userId: string, id: number) {
  const rec = (await store.listRecommendations(userId)).find((r) => r.id === id);
  if (!rec) throw new Error("Recommendation not found");
  await store.updateRecommendation(userId, id, { favorite: !rec.favorite });
}

/** The coming Saturday (or today, if today is Saturday). */
export function nextSaturday(today: ISODate): ISODate {
  return addDays(today, (6 - weekdayOf(today) + 7) % 7);
}

/** Turn a "place" idea into a "Places to Visit" planner item on the next Saturday. */
export async function planVisit(store: DataStore, userId: string, id: number, today: ISODate) {
  const rec = (await store.listRecommendations(userId)).find((r) => r.id === id);
  if (!rec) throw new Error("Recommendation not found");
  return store.insertPlannerItem(userId, {
    title: `Visit: ${rec.title}`,
    category: rec.kind === "place" ? "place" : "personal",
    date: nextSaturday(today),
    startTime: null,
    endTime: null,
    location: rec.title,
    notes: rec.description,
  });
}
