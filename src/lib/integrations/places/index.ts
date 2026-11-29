// Picks the place-search provider: Google Places when configured, otherwise the demo catalogue.

import { DemoPlacesProvider } from "./demo";
import { GooglePlacesProvider } from "./google";
import { PlacesError, type PlacesProvider, type PlaceSuggestion } from "./types";

export function getPlacesProvider(env: Record<string, string | undefined> = process.env): PlacesProvider {
  const key = env.GOOGLE_PLACES_API_KEY?.trim();
  if (env.PLACES_PROVIDER === "google" && key) return new GooglePlacesProvider({ apiKey: key });
  return new DemoPlacesProvider();
}

/**
 * Search, and if Google Places fails (bad key, quota, offline), answer from the built-in catalogue
 * with a short note instead of an error.
 */
export async function searchPlaces(
  provider: PlacesProvider,
  query: string,
  opts: { city?: string } = {},
): Promise<{ results: PlaceSuggestion[]; notice: string | null; source: string }> {
  try {
    return { results: await provider.search(query, opts), notice: null, source: provider.label };
  } catch (error) {
    if (provider.id === "demo") throw error;
    const why = error instanceof PlacesError ? error.message : "Google Places couldn't answer.";
    const fallback = new DemoPlacesProvider();
    return { results: await fallback.search(query, opts), notice: `${why} Showing curated picks instead.`, source: fallback.label };
  }
}

export type { PlacesProvider, PlaceSuggestion } from "./types";
