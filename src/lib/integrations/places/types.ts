// The "contract" for looking up places (restaurants, sights…) by text.
// Phase 1: a small built-in demo catalogue. Phase 2: Google Places, same contract.

import type { BookingPlatform, PlaceCategory, PriceRange } from "../../data/types";

export type PlaceSuggestion = {
  name: string;
  region: string | null; // e.g. "Europe"
  country: string | null; // e.g. "Spain"
  city: string;
  category: PlaceCategory;
  description: string | null; // e.g. "Japanese · omakase, sushi" (used to match cuisines)
  address: string | null;
  mapsUrl: string | null;
  googlePlaceId: string | null;
  publicRating: number | null; // e.g. Google's 4.6 — for information only
  reviewCount: number | null; // how many reviews that rating is based on
  priceRange: PriceRange | null; // "$" … "$$"
  bookingPlatform: BookingPlatform | null; // null = not known
  bookingUrl: string | null;
  phone: string | null;
  email: string | null; // Google never provides emails: only places you saved yourself can have one
  website?: string | null; // the restaurant's own site (from Google)
  /** Google says it takes reservations (its Maps page then shows "Reserve a table"). Null = unknown. */
  reservable?: boolean | null;
};

export interface PlacesProvider {
  readonly id: "demo" | "google";
  readonly label: string;
  search(query: string, opts?: { city?: string }): Promise<PlaceSuggestion[]>;
}

export class PlacesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlacesError";
  }
}
