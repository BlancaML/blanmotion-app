// Trips: a city + dates, with a packing list. Its plans (Planner events in those dates) and places
// (your Favourites / Wishlist in that city) are found automatically, so nothing is entered twice.
// Plain functions with no database code, shared by the pages, actions and tests.

import { addDays, daysBetween, isValidISODate, type ISODate } from "./dates";
import type { NewPlannerItem, NewTrip, PlannerItem, Trip } from "./data/types";
import { canonicalCountry, formatLocation, guessLocation, regionForCountry } from "./geo";

export { packingSuggestions } from "./packing";

export const MAX_TRIP_DAYS = 60;

const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function validateTrip(input: Record<string, unknown>): { ok: true; value: NewTrip } | { ok: false; error: string } {
  const city = text(input.city, 60);
  if (!city) return { ok: false, error: "Where are you going? Add a city or area." };
  const countryText = text(input.country, 60) || guessLocation(city)?.country || "";
  const country = countryText ? canonicalCountry(countryText) : null;
  const start = String(input.startDate ?? "");
  const end = String(input.endDate ?? "") || start;
  if (!isValidISODate(start)) return { ok: false, error: "Please pick the first day of the trip." };
  if (!isValidISODate(end)) return { ok: false, error: "The last day doesn't look right." };
  if (end < start) return { ok: false, error: "The last day must be on or after the first day." };
  if (daysBetween(start, end) + 1 > MAX_TRIP_DAYS) return { ok: false, error: `Trips can last up to ${MAX_TRIP_DAYS} days.` };
  const name = text(input.name, 80) || `${city} trip`;
  return {
    ok: true,
    value: { name, city: city.charAt(0).toUpperCase() + city.slice(1), country, region: regionForCountry(country), startDate: start, endDate: end, notes: text(input.notes, 1000) || null },
  };
}

export const tripDays = (t: Pick<Trip, "startDate" | "endDate">) => daysBetween(t.startDate, t.endDate) + 1;

export type TripTiming = { kind: "upcoming"; inDays: number } | { kind: "now"; day: number; of: number } | { kind: "past" };

export function tripTiming(t: Pick<Trip, "startDate" | "endDate">, today: ISODate): TripTiming {
  if (today < t.startDate) return { kind: "upcoming", inDays: daysBetween(today, t.startDate) };
  if (today <= t.endDate) return { kind: "now", day: daysBetween(t.startDate, today) + 1, of: tripDays(t) };
  return { kind: "past" };
}

export function timingLabel(timing: TripTiming): string {
  if (timing.kind === "now") return `On the trip · day ${timing.day} of ${timing.of}`;
  if (timing.kind === "past") return "Done";
  if (timing.inDays === 1) return "Tomorrow";
  return timing.inDays < 14 ? `In ${timing.inDays} days` : `In ${Math.round(timing.inDays / 7)} weeks`;
}

/** Upcoming and current trips (soonest first), then past ones (most recent first). */
export function splitTrips(trips: Trip[], today: ISODate) {
  const upcoming = trips.filter((t) => t.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = trips.filter((t) => t.endDate < today).sort((a, b) => b.startDate.localeCompare(a.startDate));
  return { upcoming, past };
}

/** Same city and overlapping dates = the same trip (so planning it twice doesn't create two trips). */
export function findSameTrip(trips: Trip[], t: Pick<NewTrip, "city" | "startDate" | "endDate">): Trip | null {
  return (
    trips.find((x) => x.city.toLowerCase() === t.city.toLowerCase() && x.startDate <= t.endDate && t.startDate <= x.endDate) ?? null
  );
}

/** The Planner month and day to open for a trip ("+ Add plans"). */
export const plannerLinkFor = (t: Pick<Trip, "startDate">) => `/planner?month=${t.startDate.slice(0, 7)}&date=${t.startDate}#add-event`;

// ---------- The trip in the Planner ----------
// A trip only goes into the Planner when you say so ("📅 Add to Planner"), as one ✈️ Trips event per day.
// Those events are recognised by their title, so moving or deleting the trip can move or remove them.

/** "Trip: Manchester, United Kingdom" (the same title Ideas uses for trips). */
export const tripPlannerTitle = (t: Pick<Trip, "city" | "country">) => `Trip: ${formatLocation(t)}`;

export function tripPlannerItems(t: Pick<Trip, "name" | "city" | "country" | "startDate" | "endDate" | "notes">): NewPlannerItem[] {
  const n = tripDays(t);
  return Array.from({ length: n }, (_, i) => ({
    title: tripPlannerTitle(t),
    category: "trip" as const,
    date: addDays(t.startDate, i),
    startTime: null,
    endTime: null,
    location: formatLocation(t),
    notes: `${n > 1 ? `Day ${i + 1} of ${n}. ` : ""}${t.name}${t.notes ? ` · ${t.notes}` : ""}`.slice(0, 500),
  }));
}

/** The trip's own day events already in the Planner (same title, Trips category, within the trip's dates). */
export function tripDaysInPlanner<T extends Pick<PlannerItem, "title" | "category" | "date">>(
  t: Pick<Trip, "city" | "country" | "startDate" | "endDate">,
  items: T[],
): T[] {
  const title = tripPlannerTitle(t).toLowerCase();
  return items.filter((i) => i.category === "trip" && i.title.trim().toLowerCase() === title && i.date >= t.startDate && i.date <= t.endDate);
}
