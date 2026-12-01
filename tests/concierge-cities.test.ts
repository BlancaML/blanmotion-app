// The concierge understands any city ("in Atlanta"), sends Gemini only the relevant saved places, and aims for 5 options.

import { describe, expect, it } from "vitest";
import { SqliteStore } from "@/lib/data/sqlite";
import type { LlmClient } from "@/lib/integrations/llm/types";
import type { PlacesProvider, PlaceSuggestion } from "@/lib/integrations/places/types";
import { MAX_OPTIONS, cityAfterIn, findReservationOptions, goodNewPlace, parseReservationRequest, placesForAi, reasonDeniesCuisine, validateAiChoice } from "@/lib/services/concierge";

const TODAY = "2026-12-01";
const USER = "test@example.com";

describe("understanding the city", () => {
  it("finds a city the app doesn't know, after “in”", () => {
    const none = new Set<string>(["friday", "tomorrow"]);
    expect(cityAfterIn("dinner in atlanta for 10 next Friday at 19.30", none)).toBe("Atlanta");
    expect(cityAfterIn("Japanese in Atlanta for five tomorrow at 21.00", none)).toBe("Atlanta");
    expect(cityAfterIn("brunch in salt lake city on sunday", none)).toBe("Salt Lake City");
    expect(cityAfterIn("a table in the evening for 2", none)).toBeNull();
    expect(cityAfterIn("dinner for 2 at 21:00", none)).toBeNull();
    const parsed = parseReservationRequest("Japanese in Atlanta for five tomorrow at 21.00", TODAY, ["Barcelona"], ["Spain"]);
    expect(parsed).toMatchObject({ city: "Atlanta", cuisine: "japanese", partySize: 5 });
    // Known cities and countries still win.
    expect(parseReservationRequest("tapas in Barcelona on Friday", TODAY, ["Barcelona"]).city).toBe("Barcelona");
    expect(parseReservationRequest("sushi in Japan next week", TODAY, [], ["Japan"])).toMatchObject({ city: null, country: "Japan" });
  });

  it("takes the city from Gemini's answer too", () => {
    const choice = validateAiChoice({ choices: [], suggestions: [{ name: "Umi", reason: "Top sushi.", priceRange: "$$$$", rating: 4.7 }], date: "", time: "", partySize: 5, city: " Atlanta ", restaurantName: "" }, []);
    expect(choice?.city).toBe("Atlanta");
  });

  it("sends Gemini only the saved places that matter (shorter prompt, faster answer)", () => {
    const p = (id: number, city: string, country: string, rating = 4) => ({ id, city, country, rating }) as never;
    const places = [p(1, "Barcelona", "Spain", 5), p(2, "Lisbon", "Portugal"), p(3, "Madrid", "Spain", 3)];
    expect(placesForAi(places, { city: "barcelona", country: null }).map((x: { id: number }) => x.id)).toEqual([1]);
    expect(placesForAi(places, { city: null, country: "Spain" }).map((x: { id: number }) => x.id)).toEqual([1, 3]);
    expect(placesForAi(places, { city: "Atlanta", country: null })).toEqual([]);
  });
});

describe("always aiming for 5 options", () => {
  it("with nothing saved there, Gemini's picks and Google's best-rated results fill the list", async () => {
    const store = new SqliteStore(":memory:");
    const google = (name: string, rating: number, reviews: number): PlaceSuggestion => ({
      name, region: "North America", country: "United States", city: "Atlanta", category: "restaurant", description: "Japanese restaurant",
      address: `${name} St, Atlanta`, mapsUrl: null, googlePlaceId: name, publicRating: rating, reviewCount: reviews, priceRange: "$$$",
      bookingPlatform: null, bookingUrl: null, phone: null, email: null,
    });
    const results = [google("Umi", 4.7, 2100), google("Okay Sushi", 3.9, 40), google("MF Sushi", 4.6, 1500), google("Nakato", 4.5, 1800), google("Tomo", 4.6, 900), google("O-Ku", 4.4, 1200)];
    const places: PlacesProvider = {
      id: "google",
      label: "Google Places",
      search: async (query) => results.filter((r) => query.toLowerCase().includes("restaurant") || query.toLowerCase().includes(r.name.toLowerCase())),
    } as PlacesProvider;
    const llm: LlmClient = {
      id: "gemini",
      label: "Gemini",
      generateJson: async () => ({ choices: [], date: "2026-12-02", time: "21:00", partySize: 5, city: "Atlanta", restaurantName: "", suggestions: [{ name: "Umi", reason: "Atlanta's top omakase.", priceRange: "$$$$", rating: 4.7 }] }),
    };
    try {
      const result = await findReservationOptions(store, USER, "Japanese in Atlanta for five tomorrow at 21.00", TODAY, { llm, engine: "gemini", places });
      if (!result.ok) throw new Error(result.message);
      expect(result.options).toHaveLength(MAX_OPTIONS);
      // Gemini's pick first, then Google's results by rating and number of reviews; the weak one is last or left out.
      expect(result.options.map((o) => o.name)).toEqual(["Umi", "MF Sushi", "Tomo", "Nakato", "O-Ku"]);
      expect(result.options[0]).toMatchObject({ city: "Atlanta", reviews: { rating: 4.7, source: "Google" } });
    } finally {
      store.close();
    }
  });
});

describe("only good matches: ≥4★ on Google and the cuisine you asked for", () => {
  it("checks each new place", () => {
    const google = { checkRating: true };
    expect(goodNewPlace({ name: "Subway", description: "sandwich shop", publicRating: 3.9 }, "japanese", google)).toBe(false);
    expect(goodNewPlace({ name: "Subway", description: "sandwich shop", publicRating: 4.2 }, "japanese", { ...google, supportedBy: "Subway Not a Japanese restaurant." })).toBe(false);
    expect(goodNewPlace({ name: "Tasca do Chico", description: "portuguese restaurant", publicRating: 4.6 }, "japanese", { ...google, supportedBy: "japanese restaurant" })).toBe(false);
    expect(goodNewPlace({ name: "Aya Sushi", description: "japanese restaurant", publicRating: 3.8 }, "japanese", google)).toBe(false); // under 4★
    expect(goodNewPlace({ name: "Aya Sushi", description: "sushi restaurant", publicRating: 4.5 }, "japanese", google)).toBe(true);
    // Filed by Google as plain "restaurant", but its name or the AI's reason says Japanese.
    expect(goodNewPlace({ name: "Kabuki Lisboa", description: "restaurant", publicRating: 4.5 }, "japanese", { ...google, supportedBy: "Kabuki Lisboa Refined Japanese tasting menus." })).toBe(true);
    expect(reasonDeniesCuisine("Not a Japanese restaurant.", "japanese")).toBe(true);
    expect(reasonDeniesCuisine("Excellent sushi counter.", "japanese")).toBe(false);
    // No cuisine asked: only the rating matters.
    expect(goodNewPlace({ name: "Cervejaria Ramiro", description: "seafood restaurant", publicRating: 4.5 }, null, google)).toBe(true);
  });

  it("drops Gemini's wrong or unverifiable picks and keeps Google's good ones", async () => {
    const store = new SqliteStore(":memory:");
    const g = (name: string, description: string, rating: number): PlaceSuggestion => ({
      name, region: "Europe", country: "Portugal", city: "Lisboa", category: "restaurant", description, address: null, mapsUrl: null,
      googlePlaceId: name, publicRating: rating, reviewCount: 800, priceRange: "$$", bookingPlatform: null, bookingUrl: null, phone: null, email: null,
    });
    const catalogue = [g("Subway", "sandwich shop", 3.9), g("Aya Sushi", "sushi restaurant", 4.6), g("Kabuki Lisboa", "japanese restaurant", 4.5), g("Sea Me", "seafood restaurant", 4.5), g("Confraria", "japanese restaurant", 4.4), g("Midori", "japanese restaurant", 3.7)];
    const places = {
      id: "google",
      label: "Google Places",
      search: async (q: string) => catalogue.filter((r) => q.toLowerCase().includes("restaurant") ? true : q.toLowerCase() === r.name.toLowerCase()),
    } as unknown as PlacesProvider;
    const llm: LlmClient = {
      id: "gemini",
      label: "Gemini",
      generateJson: async () => ({
        choices: [], date: "2026-12-18", time: "21:00", partySize: 5, city: "Lisboa", restaurantName: "",
        suggestions: [
          { name: "Subway", reason: "Not a Japanese restaurant.", priceRange: "$", rating: 3.9 },
          { name: "Made Up Sushi Palace", reason: "Great sushi.", priceRange: "$$", rating: 4.8 }, // Google doesn't know it
          { name: "Kabuki Lisboa", reason: "Refined Japanese.", priceRange: "$$$$", rating: 4.5 },
        ],
      }),
    };
    try {
      const result = await findReservationOptions(store, USER, "Japanese restaurant in Lisboa Dec 18, friday at 2100 for five people", TODAY, { llm, engine: "gemini", places });
      if (!result.ok) throw new Error(result.message);
      const names = result.options.map((o) => o.name);
      expect(names[0]).toBe("Kabuki Lisboa");
      expect(names).toEqual(expect.arrayContaining(["Aya Sushi", "Confraria"]));
      for (const bad of ["Subway", "Made Up Sushi Palace", "Sea Me", "Midori"]) expect(names).not.toContain(bad);
      expect(result.options.every((o) => (o.reviews?.rating ?? 0) >= 4)).toBe(true);
    } finally {
      store.close();
    }
  });
});

describe("new places must be in the city you asked for", () => {
  it("knows local and English city names", async () => {
    const { sameCity, isInCity } = await import("@/lib/geo");
    expect(sameCity("Lisboa", "Lisbon")).toBe(true);
    expect(sameCity("München", "Munich")).toBe(true);
    expect(sameCity("Miami Beach", "Atlanta")).toBe(false);
    expect(isInCity({ city: "Miami Beach", address: "1766 Bay Rd, Miami Beach, FL 33139, USA" }, "Atlanta")).toBe(false);
    expect(isInCity({ city: "Lisboa", address: "R. Augusta 238, 1100-056 Lisboa, Portugal" }, "Lisbon")).toBe(true);
    expect(isInCity({ city: "Unknown", address: "1000 Peachtree St NE, Atlanta, GA 30309" }, "Atlanta")).toBe(true);
  });

  it("drops Gemini's pick when Google's only match is in another city (Otoro in Miami Beach for Atlanta)", async () => {
    const store = new SqliteStore(":memory:");
    const g = (name: string, city: string, address: string, rating = 4.7): PlaceSuggestion => ({
      name, region: "North America", country: "United States", city, category: "restaurant", description: "japanese restaurant", address,
      mapsUrl: null, googlePlaceId: name, publicRating: rating, reviewCount: 500, priceRange: "$$$", bookingPlatform: null, bookingUrl: null, phone: null, email: null,
    });
    const otoroMiami = g("Otoro", "Miami Beach", "1766 Bay Rd, Miami Beach, FL 33139, USA", 4.9);
    const atlanta = [g("Umi", "Atlanta", "3050 Peachtree Rd NW, Atlanta, GA"), g("MF Sushi", "Atlanta", "299 N Highland Ave NE, Atlanta, GA"), g("Sushi in Decatur", "Decatur", "1 Decatur Sq, Decatur, GA")];
    const places = {
      id: "google",
      label: "Google Places",
      search: async (q: string) => (q.toLowerCase().startsWith("otoro") ? [otoroMiami] : q.toLowerCase().includes("restaurant") ? atlanta : []),
    } as unknown as PlacesProvider;
    const llm: LlmClient = {
      id: "gemini",
      label: "Gemini",
      generateJson: async () => ({ choices: [], date: "2026-12-10", time: "21:00", partySize: 5, city: "Atlanta", restaurantName: "", suggestions: [{ name: "Otoro", reason: "Fresh fish and Japanese rolls.", priceRange: "$$$", rating: 4.9 }] }),
    };
    try {
      const result = await findReservationOptions(store, USER, "Japanese for 5 people in Atlanta 10 December at 21.00", TODAY, { llm, engine: "gemini", places });
      if (!result.ok) throw new Error(result.message);
      expect(result.options.map((o) => o.name)).toEqual(["Umi", "MF Sushi"]); // no Miami Beach, no Decatur
      expect(result.options.every((o) => o.city === "Atlanta")).toBe(true);
    } finally {
      store.close();
    }
  });
});
