// Booking platforms, booking links and the "request a table" email.
// Plain functions, shared by the concierge, the place form and the tests.

import type { BookingPlatform, PriceRange } from "./data/types";

export const PRICE_RANGES: { id: PriceRange; label: string }[] = [
  { id: "$", label: "$ · Budget" },
  { id: "$$", label: "$$ · Moderate" },
  { id: "$$$", label: "$$$ · Upscale" },
  { id: "$$$$", label: "$$$$ · Special occasion" },
];

export const isPriceRange = (value: unknown): value is PriceRange => PRICE_RANGES.some((p) => p.id === value);
import { formatLong, type ISODate } from "./dates";

export const BOOKING_PLATFORMS: { id: BookingPlatform; label: string; badge: string; online: boolean }[] = [
  { id: "google", label: "Reserve with Google", badge: "bg-blue-50 text-blue-700 ring-blue-200", online: true },
  { id: "thefork", label: "TheFork", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", online: true },
  { id: "sevenrooms", label: "SevenRooms", badge: "bg-stone-100 text-stone-700 ring-stone-300", online: true },
  { id: "phone", label: "Phone / Email only", badge: "bg-amber-50 text-amber-800 ring-amber-200", online: false },
];

export function isBookingPlatform(value: unknown): value is BookingPlatform {
  return BOOKING_PLATFORMS.some((p) => p.id === value);
}

/** Unknown platforms are treated like "phone / email only": we never pretend a place books online. */
export function getBookingPlatform(id: BookingPlatform | null | undefined) {
  return BOOKING_PLATFORMS.find((p) => p.id === id) ?? BOOKING_PLATFORMS.find((p) => p.id === "phone")!;
}

export function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export const isValidEmail = (value: string) => /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[a-z]{2,}$/i.test(value) && value.length <= 120;
export const isValidPhone = (value: string) => /^\+?[\d\s().-]{6,30}$/.test(value);

/**
 * Where "Book selected slot" takes you:
 *  • the restaurant's own booking page, if you saved one (a "direct" link);
 *  • otherwise a search that finds it: Google Maps (which shows "Reserve a table") for Reserve with Google,
 *    or a web search for the restaurant on TheFork / SevenRooms.
 */
export function bookingLinkFor(place: {
  name: string;
  city: string;
  mapsLink: string; // from mapsLinkFor() in lib/places.ts
  bookingPlatform: BookingPlatform | null;
  bookingUrl: string | null;
}): { url: string; direct: boolean } {
  if (place.bookingUrl && isHttpsUrl(place.bookingUrl)) return { url: place.bookingUrl, direct: true };
  if (place.bookingPlatform === "thefork" || place.bookingPlatform === "sevenrooms") {
    const q = `${place.name} ${place.city} ${getBookingPlatform(place.bookingPlatform).label}`;
    return { url: `https://www.google.com/search?q=${encodeURIComponent(q)}`, direct: false };
  }
  return { url: place.mapsLink, direct: false };
}

export type ReservationEmail = { to: string | null; subject: string; body: string; mailto: string; gmail: string | null };

/** Opens Gmail's "new message" window, already filled in (to, subject, text). */
export const gmailComposeLink = (to: string, subject: string, body: string) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

/** A polite, pre-filled table request. You read it, change anything, and send it yourself. */
export function buildReservationEmail(input: {
  restaurant: string;
  email: string | null;
  date: ISODate;
  time: string;
  partySize: number;
  /** Your name, to sign the email. */
  signature?: string | null;
}): ReservationEmail {
  const people = `${input.partySize} ${input.partySize === 1 ? "person" : "people"}`;
  const subject = `Table request: ${people}, ${formatLong(input.date)} at ${input.time}`;
  const body = [
    `Hello ${input.restaurant} team,`,
    "",
    `I'd like to request a table for ${people} on ${formatLong(input.date)} at ${input.time}.`,
    "If that time is full, a little earlier or later would also work for us.",
    "",
    "Could you let me know if you can confirm it?",
    "",
    "Thank you very much,",
    input.signature?.trim() || "[Your name]",
  ].join("\n");
  const to = input.email && isValidEmail(input.email) ? input.email : null;
  const mailto = `mailto:${to ?? ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { to, subject, body, mailto, gmail: to ? gmailComposeLink(to, subject, body) : null };
}

/** "+34 000 000 101" → "tel:+34000000101" */
export const telLink = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
