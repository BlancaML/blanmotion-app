// Google Places adapter (Places API "Text Search", new version), using plain fetch.
// Turned on with PLACES_PROVIDER=google and GOOGLE_PLACES_API_KEY in .env.local (Phase 2).

import type { PlaceCategory, PriceRange } from "../../data/types";
import { canonicalCountry, regionForCountry } from "../../geo";
import { PlacesError, type PlacesProvider, type PlaceSuggestion } from "./types";

// Ask Google only for the fields we use (this also keeps the cost down).
const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.rating",
  "places.googleMapsUri",
  "places.primaryType",
  "places.userRatingCount",
  "places.priceLevel",
  "places.addressComponents",
  // Not requested on purpose (they're in a pricier Google tier): places.internationalPhoneNumber,
  // places.websiteUri, places.reservable. The code below already reads them if they're ever added back.
].join(",");

const PRICE_LEVELS: Record<string, PriceRange> = {
  PRICE_LEVEL_INEXPENSIVE: "$",
  PRICE_LEVEL_MODERATE: "$$",
  PRICE_LEVEL_EXPENSIVE: "$$$",
  PRICE_LEVEL_VERY_EXPENSIVE: "$$$$",
};

type GooglePlace = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  rating?: number;
  googleMapsUri?: string;
  primaryType?: string;
  userRatingCount?: number;
  priceLevel?: string;
  addressComponents?: { longText?: string; shortText?: string; types?: string[] }[];
  internationalPhoneNumber?: string;
  websiteUri?: string;
  reservable?: boolean;
};

/**
 * City + country from Google's structured address (much more reliable than splitting the text):
 * the city is the "locality" (or "postal_town" in the UK, or the district), the country is "country".
 * Falls back to reading the address text.
 */
export function locationFromGoogle(p: Pick<GooglePlace, "addressComponents" | "formattedAddress">) {
  const parts = p.addressComponents ?? [];
  const find = (...types: string[]) => {
    for (const t of types) {
      const hit = parts.find((c) => c.types?.includes(t) && c.longText);
      if (hit) return hit.longText!;
    }
    return null;
  };
  const countryText = find("country");
  const country = countryText ? canonicalCountry(countryText) : countryFromAddress(p.formattedAddress);
  const city = find("locality", "postal_town", "administrative_area_level_3", "sublocality", "administrative_area_level_2") ?? cityFromAddress(p.formattedAddress);
  return { city, country, region: regionForCountry(country) };
}

export function categoryFromGoogleType(type: string | undefined): PlaceCategory {
  if (!type) return "other";
  if (type === "ski_resort") return "ski_resort";
  if (type.includes("restaurant") || type === "meal_takeaway") return "restaurant";
  if (type.includes("cafe") || type.includes("coffee") || type === "bakery") return "cafe";
  if (type.includes("bar") || type === "night_club" || type === "pub") return "bar";
  if (type.includes("museum") || type === "art_gallery") return "museum";
  if (type.includes("park") || type === "garden") return "park";
  if (type.includes("beach")) return "beach";
  if (type.includes("store") || type.includes("market") || type === "shopping_mall") return "shop";
  if (type.includes("tourist") || type.includes("landmark") || type.includes("monument")) return "sight";
  return "other";
}

export class GooglePlacesProvider implements PlacesProvider {
  readonly id = "google" as const;
  readonly label = "Google Places";

  constructor(private readonly opts: { apiKey: string; fetch?: typeof fetch }) {}

  async search(query: string, opts: { city?: string } = {}): Promise<PlaceSuggestion[]> {
    const doFetch = this.opts.fetch ?? fetch;
    const textQuery = opts.city ? `${query} in ${opts.city}` : query;
    let res: Response;
    try {
      res = await doFetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": this.opts.apiKey,
          "X-Goog-FieldMask": FIELD_MASK,
        },
        body: JSON.stringify({ textQuery }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new PlacesError("Couldn't reach Google Places. Check your internet connection.");
    }
    if (!res.ok) {
      throw new PlacesError(
        res.status === 403 || res.status === 401
          ? "Google Places rejected the API key."
          : "Google Places couldn't answer just now. Please try again in a moment.",
      );
    }
    const data = (await res.json()) as { places?: GooglePlace[] };
    return (data.places ?? []).slice(0, 8).map((p) => {
      const location = locationFromGoogle(p);
      return {
        name: p.displayName?.text ?? "Unnamed place",
        region: location.region,
        country: location.country,
        // Google's structured city wins; otherwise the city you searched in; otherwise a guess from the address.
        city: p.addressComponents?.length && location.city !== "Unknown" ? location.city : (opts.city ?? location.city),
        category: categoryFromGoogleType(p.primaryType),
        // "japanese_restaurant" → "japanese restaurant", so cuisine matching works with Google results too.
        description: p.primaryType ? p.primaryType.replace(/_/g, " ") : null,
        address: p.formattedAddress ?? null,
        mapsUrl: p.googleMapsUri ?? null,
        googlePlaceId: p.id ?? null,
        publicRating: p.rating ?? null,
        reviewCount: p.userRatingCount ?? null,
        priceRange: (p.priceLevel && PRICE_LEVELS[p.priceLevel]) || null,
        bookingPlatform: null,
        bookingUrl: null,
        phone: p.internationalPhoneNumber ?? null,
        email: null, // Google has no email addresses
        website: p.websiteUri && /^https?:\/\//.test(p.websiteUri) ? p.websiteUri : null,
        reservable: typeof p.reservable === "boolean" ? p.reservable : null,
      };
    });
  }
}

/** Best guess at the country from "Street 1, 08003 Barcelona, Spain" → "Spain" ("…, USA" → "United States"). */
export function countryFromAddress(address: string | undefined): string | null {
  const parts = (address ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return parts.length >= 2 ? canonicalCountry(parts[parts.length - 1]) : null;
}

/** Best guess at the city: "Street 1, 08003 Barcelona, Spain" → "Barcelona"; "1 Main St, New York, NY 10001, USA" → "New York". */
export function cityFromAddress(address: string | undefined) {
  const parts = (address ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  let index = parts.length >= 2 ? parts.length - 2 : 0;
  // US-style "NY 10001" (a state code + zip) sits between the city and the country.
  if (index > 0 && /^[A-Z]{2}\s+\d/.test(parts[index])) index -= 1;
  return (parts[index] ?? "").replace(/^\d[\d\s-]*/, "").replace(/\s+\d[\d\s-]*$/, "").trim() || "Unknown";
}
