// Picks the place-search provider: Google Places when configured, otherwise the demo catalogue.

import { DemoPlacesProvider } from "./demo";
import { GooglePlacesProvider } from "./google";
import type { PlacesProvider } from "./types";

export function getPlacesProvider(env: Record<string, string | undefined> = process.env): PlacesProvider {
  const key = env.GOOGLE_PLACES_API_KEY?.trim();
  if (env.PLACES_PROVIDER === "google" && key) return new GooglePlacesProvider({ apiKey: key });
  return new DemoPlacesProvider();
}

export type { PlacesProvider, PlaceSuggestion } from "./types";
