// Ideas → your lists: "✨ Save to Wishlist" (a place on /places), "📅 Add to Planner" and "📚 Add to Readings".
// Plain functions (no database code), shared by the server actions, the page and the tests.

import { getCategory, isCategoryId, type CategoryId } from "./categories";
import { addDays, isValidISODate, type ISODate } from "./dates";
import type { NewPlannerItem, PlaceCategory, Recommendation } from "./data/types";
import { canonicalCountry, guessLocation } from "./geo";
import { validateNewPlace } from "./places";

type Idea = Pick<Recommendation, "kind" | "title" | "description" | "tag">;

/** Most days a multi-day plan can fill in the calendar. */
export const MAX_PLAN_DAYS = 31;

/**
 * Where an idea is, from its title:
 *  "Lisbon, Portugal"                       → Lisbon / Portugal (a city trip)
 *  "Caminito del Rey — Málaga, Spain"        → Caminito del Rey in Málaga / Spain
 *  "Sunrise hike"                            → null (you pick the city when saving)
 */
export function ideaLocation(title: string): { name: string; city: string; country: string } | null {
  const [name, where] = title.includes(" — ") ? title.split(" — ", 2).map((s) => s.trim()) : [null, title.trim()];
  const parts = where.split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const city = parts.slice(0, -1).join(", ");
    return { name: name || city, city, country: canonicalCountry(parts.at(-1)!) };
  }
  // A single known city ("Kyoto").
  const known = guessLocation(where);
  return known ? { name: name || where, city: where, country: known.country } : null;
}

const OUTDOOR = /hike|hiking|trail|walk|outdoor|nature|mountain|lake|coast|beach|park|garden|forest|kayak|cycling|sunrise/i;
const TRIP = /trip|city break|getaway|weekend|dream/i;

const text = (i: Idea) => `${i.tag ?? ""} ${i.title} ${i.description}`;

/** The Planner category an idea goes to by default. */
export function defaultIdeaCategory(idea: Idea): CategoryId {
  if (idea.kind === "book") return "readings";
  if (idea.kind === "meal") return "meal";
  const t = text(idea);
  if (OUTDOOR.test(idea.tag ?? "") || (!TRIP.test(idea.tag ?? "") && OUTDOOR.test(t))) return "outdoor";
  if (TRIP.test(idea.tag ?? "")) return "trip";
  return "place";
}

/** Which kind of saved place an idea becomes on /places. */
export function ideaPlaceCategory(idea: Idea): PlaceCategory {
  const t = text(idea);
  // A whole city ("Edinburgh, Scotland", tagged Trip / City break) is a sight, whatever its description mentions.
  if (TRIP.test(idea.tag ?? "")) return "sight";
  // Whole words only, so "bookshops" isn't a shop and "skip" isn't skiing.
  if (/\bski(ing)?\b/i.test(t)) return "ski_resort";
  if (/\b(beach|coast(al)?)\b/i.test(t)) return "beach";
  if (OUTDOOR.test(idea.tag ?? "") || OUTDOOR.test(idea.title)) return "park";
  if (/\b(museum|gallery)\b/i.test(t)) return "museum";
  if (/\b(markets?|shops?|shopping)\b/i.test(t)) return "shop";
  return "sight";
}

/** The categories offered in "📅 Add to Planner" for places & trips (the default first). */
export function plannerChoicesFor(idea: Idea): CategoryId[] {
  const choices: CategoryId[] = ["trip", "outdoor", "place", "concert", "friends", "personal"];
  const first = defaultIdeaCategory(idea);
  return [first, ...choices.filter((c) => c !== first)];
}

/** "Atomic Habits — James Clear" → { title: "Atomic Habits", author: "James Clear" }. */
export function bookTitleAuthor(title: string): { title: string; author: string | null } {
  const [t, author] = title.split(" — ", 2).map((s) => s.trim());
  return { title: t, author: author || null };
}

/** The place to save in ✨ Wishlist (you can fill in the city / country if the idea doesn't say). */
export function ideaToWishlistPlace(idea: Idea, given: { city?: unknown; country?: unknown } = {}) {
  const found = ideaLocation(idea.title);
  const city = String(given.city ?? "").trim() || found?.city || "";
  const country = String(given.country ?? "").trim() || found?.country || "";
  const name = found?.name ?? idea.title;
  return validateNewPlace({
    name: name.slice(0, 80),
    city,
    country,
    category: ideaPlaceCategory(idea),
    // Not visited yet: the rating is only shown once you move it to ❤️ Favourite Places.
    rating: 3,
    notes: [idea.description, idea.tag ? `#${idea.tag}` : null].filter(Boolean).join(" "),
    status: "wishlist",
  });
}

const dayCount = (start: ISODate, end: ISODate) => Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;

/**
 * Planner events for an idea.
 *  • Books: "📚 Start reading: …" on the start date, and "Finish reading: …" on the end date (if you set one).
 *  • Places, trips, outdoors: one event per day from start to end (just the start date if there's no end).
 */
export function ideaToPlannerItems(
  idea: Idea,
  input: { start: unknown; end?: unknown; category?: unknown; today: ISODate },
): { ok: true; items: NewPlannerItem[] } | { ok: false; error: string } {
  const start = String(input.start ?? "");
  if (!isValidISODate(start)) return { ok: false, error: "Please pick a start date." };
  if (start < input.today) return { ok: false, error: "Pick today or a date in the future." };
  const endText = String(input.end ?? "").trim();
  if (endText && !isValidISODate(endText)) return { ok: false, error: "The end date doesn't look right." };
  const end = endText || start;
  if (end < start) return { ok: false, error: "The end date must be on or after the start date." };
  const days = dayCount(start, end);
  const category: CategoryId = isCategoryId(input.category) ? input.category : defaultIdeaCategory(idea);
  // Reading plans only add a start and a finish event, so they can be as long as you like.
  const reading = idea.kind === "book" || category === "readings";
  if (!reading && days > MAX_PLAN_DAYS) return { ok: false, error: `Plans can last up to ${MAX_PLAN_DAYS} days.` };
  const location = ideaLocation(idea.title);

  if (reading) {
    const book = bookTitleAuthor(idea.title);
    const label = book.author ? `${book.title} — ${book.author}` : book.title;
    const base = { category, startTime: null, endTime: null, location: null } as const;
    const items: NewPlannerItem[] = [
      { ...base, title: `Start reading: ${label}`.slice(0, 100), date: start, notes: (idea.description || null)?.slice(0, 500) ?? null },
    ];
    if (endText && end !== start) items.push({ ...base, title: `Finish reading: ${label}`.slice(0, 100), date: end, notes: "📚 Reading goal" });
    return { ok: true, items };
  }

  const verb: Partial<Record<CategoryId, string>> = { trip: "Trip", outdoor: "Outdoors", place: "Visit", concert: "Concert", friends: "With friends" };
  const name = location ? (location.name === location.city ? `${location.city}, ${location.country}` : location.name) : idea.title;
  const title = `${verb[category] ?? getCategory(category).label}: ${name}`.slice(0, 100);
  const items: NewPlannerItem[] = [];
  for (let i = 0; i < days; i++) {
    items.push({
      title,
      category,
      date: addDays(start, i),
      startTime: null,
      endTime: null,
      location: location ? `${location.city}, ${location.country}` : null,
      notes: `${days > 1 ? `Day ${i + 1} of ${days}. ` : ""}${idea.description}`.slice(0, 500) || null,
    });
  }
  return { ok: true, items };
}

/** Drop events that are already in your Planner (same day, category and title), so a second click never duplicates. */
export function withoutDuplicates(
  items: NewPlannerItem[],
  existing: Pick<NewPlannerItem, "title" | "category" | "date">[],
): { fresh: NewPlannerItem[]; skipped: number } {
  const key = (i: Pick<NewPlannerItem, "title" | "category" | "date">) => `${i.date}|${i.category}|${i.title.trim().toLowerCase()}`;
  const have = new Set(existing.map(key));
  const fresh = items.filter((i) => !have.has(key(i)));
  return { fresh, skipped: items.length - fresh.length };
}

/** Handy dates for the pickers: this weekend, next month, the start of summer. */
export function datePresets(today: ISODate): { label: string; date: ISODate }[] {
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const saturday = addDays(today, (6 - weekday + 7) % 7);
  const [y, m] = today.split("-").map(Number);
  const nextMonth = `${m === 12 ? y + 1 : y}-${String((m % 12) + 1).padStart(2, "0")}-01`;
  const summerYear = today > `${y}-06-21` ? y + 1 : y;
  return [
    { label: "This weekend", date: saturday },
    { label: "Next month", date: nextMonth },
    { label: "☀️ Summer", date: `${summerYear}-06-21` },
  ];
}
