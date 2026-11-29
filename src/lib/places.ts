// Saved places: categories, validation and Google Maps links.
// Plain functions with no database code, so pages, forms and tests can all use them.

import { isBookingPlatform, isHttpsUrl, isPriceRange, isValidEmail, isValidPhone } from "./booking";
import type { NewSavedPlace, PlaceCategory, PlaceStatus } from "./data/types";
import { canonicalCountry, isRegion, regionForCountry } from "./geo";

export const PLACE_CATEGORIES: { id: PlaceCategory; label: string; icon: string }[] = [
  { id: "restaurant", label: "Restaurant", icon: "🍽️" },
  { id: "cafe", label: "Café", icon: "☕" },
  { id: "bar", label: "Bar", icon: "🍸" },
  { id: "sight", label: "Sight", icon: "🏛️" },
  { id: "museum", label: "Museum", icon: "🖼️" },
  { id: "park", label: "Park", icon: "🌳" },
  { id: "beach", label: "Beach", icon: "🏖️" },
  { id: "shop", label: "Shop / market", icon: "🛍️" },
  { id: "ski_resort", label: "Ski resort", icon: "⛷️" },
  { id: "other", label: "Other", icon: "📍" },
];

export const PLACE_STATUSES: { id: PlaceStatus; label: string; icon: string; empty: string }[] = [
  { id: "favorite", label: "Favourite Places", icon: "❤️", empty: "Places you've been and loved show up here." },
  { id: "wishlist", label: "Wishlist", icon: "✨", empty: "Save ideas from Ideas, or move a place here, to plan where to go next." },
];

export function isPlaceStatus(value: unknown): value is PlaceStatus {
  return value === "favorite" || value === "wishlist";
}

export function getPlaceStatus(id: PlaceStatus) {
  return PLACE_STATUSES.find((s) => s.id === id)!;
}

export function isPlaceCategory(value: unknown): value is PlaceCategory {
  return PLACE_CATEGORIES.some((c) => c.id === value);
}

export function getPlaceCategory(id: string) {
  return PLACE_CATEGORIES.find((c) => c.id === id) ?? PLACE_CATEGORIES.at(-1)!;
}

export const stars = (rating: number) => "★".repeat(rating) + "☆".repeat(5 - rating);

/** Your saved link if you have one, otherwise a Google Maps search for "name, city" (works without any key). */
export function mapsLinkFor(place: { name: string; city: string; country?: string | null; mapsUrl: string | null }) {
  if (place.mapsUrl) return place.mapsUrl;
  const query = encodeURIComponent([place.name, place.city, place.country].filter(Boolean).join(", "));
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

/** Only accept real Google Maps links, so the app never links you to a random website. */
export function isGoogleMapsUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return (
      host === "maps.app.goo.gl" ||
      host === "goo.gl" ||
      ((host === "google.com" || host.endsWith(".google.com") || /^(www\.)?google\.[a-z.]+$/.test(host)) &&
        (url.pathname.startsWith("/maps") || host.startsWith("maps.")))
    );
  } catch {
    return false;
  }
}

const optionalText = (value: unknown, max: number) => {
  const text = String(value ?? "").trim();
  return text ? text.slice(0, max) : null;
};

export function validateNewPlace(input: Record<string, unknown>):
  | { ok: true; value: NewSavedPlace }
  | { ok: false; error: string } {
  const name = String(input.name ?? "").trim();
  if (!name) return { ok: false, error: "Please give the place a name." };
  if (name.length > 80) return { ok: false, error: "Names can be at most 80 characters." };

  const city = String(input.city ?? "").trim();
  if (!city) return { ok: false, error: "Please add the city or area (used for filtering)." };
  if (city.length > 60) return { ok: false, error: "City names can be at most 60 characters." };

  const countryText = String(input.country ?? "").trim();
  if (!countryText) return { ok: false, error: "Please add the country (used for the Region → Country → City filters)." };
  if (countryText.length > 60) return { ok: false, error: "Country names can be at most 60 characters." };
  const country = canonicalCountry(countryText);
  // For countries we know, the region always follows the country (so filters stay consistent).
  const region = regionForCountry(country) ?? (isRegion(input.region) ? input.region : null);
  if (!region) return { ok: false, error: `Please choose the region for ${country}.` };

  if (!isPlaceCategory(input.category)) return { ok: false, error: "Please choose a category." };

  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, error: "Rating must be 1 to 5 stars." };
  }

  const mapsUrl = optionalText(input.mapsUrl, 500);
  if (mapsUrl && !isGoogleMapsUrl(mapsUrl)) {
    return { ok: false, error: "The map link must be a Google Maps link (https://maps.app.goo.gl/… or https://www.google.com/maps/…)." };
  }

  const platformText = String(input.bookingPlatform ?? "").trim();
  if (platformText && !isBookingPlatform(platformText)) return { ok: false, error: "Please choose how this place takes bookings." };
  const priceText = String(input.priceRange ?? "").trim();
  if (priceText && !isPriceRange(priceText)) return { ok: false, error: "Please choose a price range from the list." };
  const bookingUrl = optionalText(input.bookingUrl, 500);
  if (bookingUrl && !isHttpsUrl(bookingUrl)) return { ok: false, error: "The booking link must start with https://" };
  const phone = optionalText(input.phone, 30);
  if (phone && !isValidPhone(phone)) return { ok: false, error: "That phone number doesn't look right (digits, spaces and + only)." };
  const email = optionalText(input.email, 120);
  if (email && !isValidEmail(email)) return { ok: false, error: "That email address doesn't look right." };

  return {
    ok: true,
    value: {
      name,
      region,
      country,
      // Tidy capitalisation so "barcelona" and "Barcelona" filter together.
      city: city.charAt(0).toUpperCase() + city.slice(1),
      category: input.category,
      rating,
      notes: optionalText(input.notes, 500),
      mapsUrl,
      googlePlaceId: optionalText(input.googlePlaceId, 200),
      priceRange: isPriceRange(priceText) ? priceText : null,
      bookingPlatform: isBookingPlatform(platformText) ? platformText : null,
      bookingUrl,
      phone,
      email,
      ...(isPlaceStatus(input.status) ? { status: input.status } : {}),
    },
  };
}
