// Booking status for "Restaurants" planner events (lunch or dinner; category key "dinner"): ⏳ pending → ✅ booked.
// Plain functions with no database code, so both databases, the pages and the tests share them.
//
// The status lives in its own `booking_status` column, and is also mirrored in the note text
// ("not booked yet" / "✅ Booked"). If a live database hasn't been updated with the new column yet,
// the app reads the status back from the note, so nothing breaks.

import type { CategoryId } from "./categories";

export type BookingStatus = "pending" | "booked";

export const BOOKING_STATUSES: readonly BookingStatus[] = ["pending", "booked"];

export function isBookingStatus(value: unknown): value is BookingStatus {
  return value === "pending" || value === "booked";
}

/** Only your own dinner plans have a booking status (not other events, nor dinners synced from a calendar). */
export function tracksBooking(item: { category: CategoryId | string; external?: unknown }) {
  return item.category === "dinner" && !item.external;
}

/** The status to store for a new or edited event. Dinners start as "pending"; everything else has none. */
export function defaultBookingStatus(category: CategoryId | string, given?: unknown): BookingStatus | null {
  if (category !== "dinner") return null;
  return isBookingStatus(given) ? given : "pending";
}

const BOOKED_IN_NOTES = /✅\s*Booked/i;

/** The status as read from the database (falls back to the note if the column is empty or missing). */
export function bookingStatusFromRow(row: { category: string; external: unknown; bookingStatus: unknown; notes: string | null }): BookingStatus | null {
  if (!tracksBooking(row)) return null;
  if (isBookingStatus(row.bookingStatus)) return row.bookingStatus;
  return row.notes && BOOKED_IN_NOTES.test(row.notes) ? "booked" : "pending";
}

const PLANNED = /📝\s*Planned for ([^:]+): not booked yet\.(?:\s*Book a table, then update this note\.)?/;
const REQUESTED = /⏳\s*Requested by email \/ phone for (.+?): waiting for the restaurant to confirm\./;
const BOOKED = /✅\s*Booked(?: via [^.]*?)? for (.+?)\./;

/**
 * Update the note so it says the same thing as the status.
 * "📝 Planned for 2 people: not booked yet. …" ⇄ "✅ Booked for 2 people." (any other text is kept).
 */
export function notesForBookingStatus(notes: string | null, status: BookingStatus): string | null {
  const text = notes ?? "";
  let next: string;
  if (status === "booked") {
    if (BOOKED.test(text) || BOOKED_IN_NOTES.test(text)) return notes;
    next = text
      .replace(PLANNED, (_m, people: string) => `✅ Booked for ${people}.`)
      .replace(REQUESTED, (_m, people: string) => `✅ Booked for ${people}.`);
    if (next === text) next = /not booked yet/i.test(text) ? text.replace(/not booked yet/gi, "Booked") : `✅ Booked. ${text}`;
  } else {
    if (PLANNED.test(text) || /not booked yet/i.test(text)) return notes;
    next = text.replace(BOOKED, (_m, people: string) => `📝 Planned for ${people}: not booked yet.`);
    if (next === text) next = text.replace(/✅\s*Booked\.?\s*/i, "");
    next = next === text ? `📝 Not booked yet. ${text}` : next;
  }
  next = next.replace(/\s+/g, " ").trim().slice(0, 500);
  return next || null;
}

/** "Dinner at Cal Pep" (or "Lunch at …") + "Cal Pep, Barcelona" → { name: "Cal Pep", city: "Barcelona" }, to find the saved place. */
export function restaurantFromItem(item: { title: string; location: string | null }): { name: string; city: string | null } | null {
  const name = item.title.replace(/^(?:dinner|lunch|brunch) at\s+/i, "").trim();
  if (!name) return null;
  const loc = item.location ?? "";
  const city = loc.toLowerCase().startsWith(name.toLowerCase() + ",") ? loc.slice(name.length + 1).trim() || null : null;
  return { name, city };
}

/** The first Google Maps link in a note, if any. */
export function mapsUrlFromNotes(notes: string | null): string | null {
  return notes?.match(/https:\/\/(?:www\.)?google\.[a-z.]+\/maps\S*|https:\/\/maps\.app\.goo\.gl\/\S+/)?.[0] ?? null;
}
