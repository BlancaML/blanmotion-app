// Tests for the Phase 1 upgrade: edit/delete, international saved places (Region → Country → City),
// the availability-first concierge with its model switcher, alerts and calendar export.
// Everything runs against a throwaway in-memory database, with fake AI / Google replies (no network).

import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PRICE_RANGES, buildReservationEmail, bookingLinkFor } from "@/lib/booking";
import { SqliteStore } from "@/lib/data/sqlite";
import type { NewSavedPlace } from "@/lib/data/types";
import { buildLocationFilters, canonicalCountry, guessLocation, regionForCountry } from "@/lib/geo";
import { DemoBookingProvider } from "@/lib/integrations/booking/demo";
import type { BookingProvider } from "@/lib/integrations/booking/types";
import { buildIcs, escapeText, foldLine } from "@/lib/integrations/calendar/ics";
import { isPlausibleToken } from "@/lib/integrations/calendar";
import { createLlmClient, hasServerKey, resolveConciergeEngine } from "@/lib/integrations/llm";
import { ClaudeClient } from "@/lib/integrations/llm/claude";
import { GeminiClient } from "@/lib/integrations/llm/gemini";
import { OpenAiClient } from "@/lib/integrations/llm/openai";
import { LlmError, type LlmClient } from "@/lib/integrations/llm/types";
import { DemoPlacesProvider } from "@/lib/integrations/places/demo";
import { GooglePlacesProvider, categoryFromGoogleType, cityFromAddress } from "@/lib/integrations/places/google";
import { getPlacesProvider } from "@/lib/integrations/places";
import { GLOBAL_PLACES } from "../scripts/data/global-places";
import { PLACE_CATEGORIES, getPlaceCategory, isGoogleMapsUrl, mapsLinkFor, validateNewPlace } from "@/lib/places";
import { buildEmailDigest, getAlerts } from "@/lib/services/alerts";
import {
  findConflicts,
  findReservationOptions,
  parseReservationRequest,
  reservationToPlannerItem,
  suggestFreeTime,
} from "@/lib/services/concierge";
import { ensureUserSetup } from "@/lib/services/dashboard";
import { deleteHabit, setHabitDone, updateHabit } from "@/lib/services/habits";
import { deletePlannerItem, setPlannerItemDone, updatePlannerItem } from "@/lib/services/planner";

const USER = "test@example.com";
const OTHER = "other@example.com";
const TODAY = "2026-11-25"; // a Wednesday → "this Friday" is 2026-11-27

let store: SqliteStore;

beforeEach(async () => {
  store = new SqliteStore(":memory:");
  await ensureUserSetup(store, USER);
});
afterEach(() => store.close());

const place = (over: Partial<NewSavedPlace> & Pick<NewSavedPlace, "name" | "city">): NewSavedPlace => ({
  region: guessLocation(over.city)?.region ?? null,
  country: guessLocation(over.city)?.country ?? null,
  category: "restaurant",
  rating: 4,
  notes: null,
  mapsUrl: null,
  googlePlaceId: null,
  bookingPlatform: null,
  bookingUrl: null,
  phone: null,
  email: null,
  priceRange: null,
  ...over,
});

async function seedPlaces() {
  return {
    brasa: await store.insertPlace(USER, place({ name: "Brasa del Born", city: "Barcelona", rating: 5, notes: "Grilled fish", bookingPlatform: "thefork" })),
    taverna: await store.insertPlace(USER, place({ name: "La Taverna", city: "Barcelona", rating: 4, notes: "Tapas and bravas", bookingPlatform: "google" })),
    veggie: await store.insertPlace(
      USER,
      place({ name: "Casa Verdura", city: "Barcelona", rating: 3, bookingPlatform: "phone", phone: "+34 000 000 101", email: "hola@casaverdura.example" }),
    ),
    bar: await store.insertPlace(USER, place({ name: "Bar Mirador", city: "Barcelona", category: "bar", rating: 5 })),
    tasca: await store.insertPlace(USER, place({ name: "Tasca do Rio", city: "Lisbon", rating: 5, notes: "Fado nights", bookingPlatform: "phone" })),
    marAzul: await store.insertPlace(USER, place({ name: "Mar Azul", city: "Lisbon", rating: 4, notes: "Seafood platter", bookingPlatform: "thefork" })),
    izakaya: await store.insertPlace(USER, place({ name: "Izakaya Hoshi", city: "Tokyo", rating: 5, bookingPlatform: "google" })),
    temple: await store.insertPlace(USER, place({ name: "Senso-ji Temple", city: "Tokyo", category: "sight", rating: 5 })),
    luna: await store.insertPlace(USER, place({ name: "Luna Trattoria", city: "New York", rating: 4, bookingPlatform: "sevenrooms" })),
  };
}

const item = (over: Partial<Parameters<SqliteStore["insertPlannerItem"]>[1]> = {}) => ({
  title: "Something",
  category: "personal" as const,
  date: TODAY,
  startTime: null,
  endTime: null,
  location: null,
  notes: null,
  ...over,
});

/** A booking provider that says every half hour around the request is free, so tests are predictable. */
const allFree: BookingProvider = {
  id: "demo",
  label: "Test availability",
  async checkAvailability({ restaurant, time }) {
    if (!restaurant.platform || restaurant.platform === "phone") return { online: false, slots: [] };
    const [h, m] = time.split(":").map(Number);
    const at = (delta: number) => {
      const t = h * 60 + m + delta;
      return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
    };
    return { online: true, slots: [-60, -30, 0, 30, 60].map(at) };
  },
};

const ask = (text: string, opts: Parameters<typeof findReservationOptions>[4] = {}) =>
  findReservationOptions(store, USER, text, TODAY, { booking: allFree, ...opts });

// ---------------------------------------------------------------------------

describe("editing and deleting habits", () => {
  it("updates name, points and days", async () => {
    const read = (await store.listHabits(USER)).find((h) => h.name === "Read")!;
    const updated = await updateHabit(store, USER, read.id, { name: "Read fiction", icon: "📖", target: "30 pages", points: 20, daysOfWeek: "12345" }, TODAY);
    expect(updated).toMatchObject({ name: "Read fiction", points: 20, daysOfWeek: "12345", target: "30 pages" });
  });

  it("keeps points already earned at their old value after editing", async () => {
    const read = (await store.listHabits(USER)).find((h) => h.name === "Read")!;
    await setHabitDone(store, USER, read.id, TODAY, true);
    await updateHabit(store, USER, read.id, { ...read, points: 50 }, TODAY);
    expect(await store.sumPoints(USER)).toBe(read.points);
  });

  it("can't edit someone else's habit", async () => {
    const read = (await store.listHabits(USER)).find((h) => h.name === "Read")!;
    await expect(updateHabit(store, OTHER, read.id, read, TODAY)).rejects.toThrow("Habit not found");
  });

  it("deleting removes the habit, its check-offs and its points, but not other habits' points", async () => {
    const [read, walk] = (await store.listHabits(USER)).filter((h) => h.name === "Read" || h.name === "Walk");
    await setHabitDone(store, USER, read.id, "2026-11-24", true);
    await setHabitDone(store, USER, read.id, TODAY, true);
    await setHabitDone(store, USER, walk.id, TODAY, true);

    expect(await deleteHabit(store, USER, read.id, TODAY)).toBe(true);
    expect(await store.getHabit(USER, read.id)).toBeNull();
    expect((await store.listHabitLogs(USER, { from: "2026-01-01", to: TODAY })).map((l) => l.habitId)).toEqual([walk.id]);
    expect(await store.sumPoints(USER)).toBe(walk.points);
  });

  it("deleting a habit you don't own does nothing", async () => {
    const read = (await store.listHabits(USER)).find((h) => h.name === "Read")!;
    expect(await deleteHabit(store, OTHER, read.id, TODAY)).toBe(false);
    expect(await store.getHabit(USER, read.id)).not.toBeNull();
  });
});

describe("editing and deleting planner items", () => {
  it("updates every field", async () => {
    const saved = await store.insertPlannerItem(USER, item({ title: "Dentist", category: "medical" }));
    const updated = await updatePlannerItem(store, USER, saved.id, item({
      title: "Dentist check-up",
      category: "medical",
      date: "2026-12-01",
      startTime: "09:30",
      endTime: "10:00",
      location: "Clinic",
      notes: "Bring card",
    }));
    expect(updated).toMatchObject({ title: "Dentist check-up", date: "2026-12-01", startTime: "09:30", location: "Clinic" });
  });

  it("deleting a finished item takes back its points", async () => {
    const saved = await store.insertPlannerItem(USER, item());
    await setPlannerItemDone(store, USER, saved.id, true, TODAY);
    expect(await store.sumPoints(USER)).toBe(5);
    await deletePlannerItem(store, USER, saved.id);
    expect(await store.getPlannerItem(USER, saved.id)).toBeNull();
    expect(await store.sumPoints(USER)).toBe(0);
  });
});

// ---------------------------------------------------------------------------

describe("world regions and countries", () => {
  it("knows countries, aliases and well-known cities", () => {
    expect(canonicalCountry("spain")).toBe("Spain");
    expect(canonicalCountry("USA")).toBe("United States");
    expect(canonicalCountry("  new   zealand ")).toBe("New Zealand");
    expect(canonicalCountry("atlantis")).toBe("Atlantis"); // unknown countries are just tidied up
    expect(regionForCountry("Japan")).toBe("Asia");
    expect(regionForCountry("uk")).toBe("Europe");
    expect(regionForCountry("Atlantis")).toBeNull();
    expect(guessLocation("Barcelona")).toEqual({ country: "Spain", region: "Europe" });
    expect(guessLocation("lisboa")).toEqual({ country: "Portugal", region: "Europe" });
    expect(guessLocation("New York")).toEqual({ country: "United States", region: "North America" });
    expect(guessLocation("Smalltown")).toBeNull();
  });
});

describe("saved places", () => {
  it("curated world places are all valid, unique and cover every category", () => {
    const keys = new Set<string>();
    for (const place of GLOBAL_PLACES) {
      const checked = validateNewPlace(place);
      expect(checked, place.name).toMatchObject({ ok: true });
      if (checked.ok) {
        expect(checked.value.region, place.name).toBeTruthy();
        expect(isGoogleMapsUrl(checked.value.mapsUrl!)).toBe(true);
      }
      expect(place.rating).toBeGreaterThanOrEqual(4);
      keys.add(`${place.name}|${place.city}`);
    }
    expect(keys.size).toBe(GLOBAL_PLACES.length);
    const used = new Set(GLOBAL_PLACES.map((p) => p.category));
    for (const c of PLACE_CATEGORIES.filter((c) => c.id !== "other")) expect(used.has(c.id), c.id).toBe(true);
  });

  it("validates the form, filling in the region from the country", () => {
    const base = { name: "X", city: "Rome", country: "Italy", category: "restaurant", rating: 4 };
    expect(validateNewPlace({ ...base, name: "" }).ok).toBe(false);
    expect(validateNewPlace({ ...base, city: "" }).ok).toBe(false);
    expect(validateNewPlace({ ...base, country: "" }).ok).toBe(false);
    expect(validateNewPlace({ ...base, category: "spaceship" }).ok).toBe(false);
    expect(validateNewPlace({ name: "Hatsvali", city: "Mestia", country: "Georgia", category: "ski_resort", rating: 5 })).toMatchObject({
      ok: true,
      value: { category: "ski_resort", region: "Europe", country: "Georgia" },
    });
    expect(getPlaceCategory("ski_resort")).toEqual({ id: "ski_resort", label: "Ski resort", icon: "⛷️" });
    expect(validateNewPlace({ ...base, rating: 6 }).ok).toBe(false);
    const ok = validateNewPlace({ name: " Trattoria ", city: "rome", country: "italy", category: "restaurant", rating: "5", notes: "" });
    expect(ok).toEqual({
      ok: true,
      value: {
        name: "Trattoria",
        region: "Europe",
        country: "Italy",
        city: "Rome",
        category: "restaurant",
        rating: 5,
        notes: null,
        mapsUrl: null,
        googlePlaceId: null,
        bookingPlatform: null,
        bookingUrl: null,
        phone: null,
        email: null,
        priceRange: null,
      },
    });
  });

  it("uses the known region for known countries, and asks for one otherwise", () => {
    // A wrong region for a known country is corrected, so the filters stay consistent.
    expect(validateNewPlace({ name: "X", city: "Kyoto", country: "Japan", region: "Europe", category: "sight", rating: 4 })).toMatchObject({
      ok: true,
      value: { region: "Asia", country: "Japan" },
    });
    expect(validateNewPlace({ name: "X", city: "Lost City", country: "Atlantis", category: "sight", rating: 4 }).ok).toBe(false);
    expect(
      validateNewPlace({ name: "X", city: "Lost City", country: "Atlantis", region: "Oceania", category: "sight", rating: 4 }),
    ).toMatchObject({ ok: true, value: { region: "Oceania", country: "Atlantis" } });
  });

  it("knows the four price ranges and checks them", () => {
    expect(PRICE_RANGES.map((p) => p.id)).toEqual(["$", "$$", "$$$", "$$$$"]);
    const base = { name: "X", city: "Rome", country: "Italy", category: "restaurant", rating: 4 };
    expect(validateNewPlace({ ...base, priceRange: "$$$" })).toMatchObject({ ok: true, value: { priceRange: "$$$" } });
    expect(validateNewPlace({ ...base, priceRange: "$$$$$" }).ok).toBe(false);
  });

  it("validates booking details", () => {
    const base = { name: "X", city: "Rome", country: "Italy", category: "restaurant", rating: 4 };
    expect(validateNewPlace({ ...base, bookingPlatform: "fax" }).ok).toBe(false);
    expect(validateNewPlace({ ...base, bookingUrl: "http://insecure.example" }).ok).toBe(false);
    expect(validateNewPlace({ ...base, email: "not-an-email" }).ok).toBe(false);
    expect(validateNewPlace({ ...base, phone: "call me" }).ok).toBe(false);
    expect(
      validateNewPlace({ ...base, bookingPlatform: "thefork", bookingUrl: "https://www.thefork.com/x", phone: "+39 000 000", email: "a@b.example" }),
    ).toMatchObject({ ok: true, value: { bookingPlatform: "thefork", bookingUrl: "https://www.thefork.com/x", phone: "+39 000 000", email: "a@b.example" } });
  });

  it("only accepts real Google Maps links", () => {
    expect(isGoogleMapsUrl("https://maps.app.goo.gl/abc123")).toBe(true);
    expect(isGoogleMapsUrl("https://www.google.com/maps/place/Somewhere")).toBe(true);
    expect(isGoogleMapsUrl("https://maps.google.com/?cid=123")).toBe(true);
    expect(isGoogleMapsUrl("https://evil.example.com/maps")).toBe(false);
    expect(isGoogleMapsUrl("http://www.google.com/maps")).toBe(false);
    expect(isGoogleMapsUrl("javascript:alert(1)")).toBe(false);
    expect(validateNewPlace({ name: "X", city: "Rome", country: "Italy", category: "bar", rating: 3, mapsUrl: "https://evil.example.com" }).ok).toBe(false);
  });

  it("builds a Maps search link when no link was saved", () => {
    expect(mapsLinkFor({ name: "Café Llum", city: "Barcelona", mapsUrl: null })).toBe(
      "https://www.google.com/maps/search/?api=1&query=Caf%C3%A9%20Llum%2C%20Barcelona",
    );
    expect(mapsLinkFor({ name: "Luna", city: "New York", country: "United States", mapsUrl: null })).toContain("New%20York%2C%20United%20States");
  });

  it("filters by region, country and city (any capitalisation), category and minimum rating, best-rated first", async () => {
    await seedPlaces();
    expect((await store.listPlaces(USER, { city: "barcelona" })).map((p) => p.name)).toEqual([
      "Bar Mirador",
      "Brasa del Born",
      "La Taverna",
      "Casa Verdura",
    ]);
    expect((await store.listPlaces(USER, { region: "europe" })).length).toBe(6);
    expect((await store.listPlaces(USER, { country: "Japan" })).map((p) => p.name)).toEqual(["Izakaya Hoshi", "Senso-ji Temple"]);
    expect((await store.listPlaces(USER, { region: "Asia", category: "restaurant" })).map((p) => p.name)).toEqual(["Izakaya Hoshi"]);
    expect((await store.listPlaces(USER, { city: "Lisbon", minRating: 5 })).map((p) => p.name)).toEqual(["Tasca do Rio"]);
    expect(await store.listPlaces(OTHER)).toEqual([]);
  });

  it("edits and deletes places", async () => {
    const { veggie } = await seedPlaces();
    const updated = await store.updatePlace(USER, veggie.id, { ...veggie, rating: 5, notes: "Much better now", bookingPlatform: "google" });
    expect(updated).toMatchObject({ rating: 5, notes: "Much better now", bookingPlatform: "google", country: "Spain", region: "Europe" });
    await store.deletePlace(USER, veggie.id);
    expect(await store.getPlace(USER, veggie.id)).toBeNull();
  });
});

describe("cascading Region → Country → City filters", () => {
  it("counts places per region, country and city", async () => {
    await seedPlaces();
    const locations = await store.listPlaceLocations(USER);
    const all = buildLocationFilters(locations, {});
    expect(all.regions).toEqual([
      { value: "Europe", count: 6 },
      { value: "Asia", count: 2 },
      { value: "North America", count: 1 },
    ]);
    expect(all.countries.map((c) => c.value)).toEqual(["Spain", "Japan", "Portugal", "United States"]);
    expect(all.cities.map((c) => `${c.value} ${c.count}`)).toEqual(["Barcelona 4", "Lisbon 2", "Tokyo 2", "New York 1"]);
  });

  it("shows only the countries and cities inside the selected region / country", async () => {
    await seedPlaces();
    const locations = await store.listPlaceLocations(USER);
    const europe = buildLocationFilters(locations, { region: "europe" });
    expect(europe.selection).toEqual({ region: "Europe" });
    expect(europe.countries).toEqual([
      { value: "Spain", count: 4 },
      { value: "Portugal", count: 2 },
    ]);
    expect(europe.cities.map((c) => c.value)).toEqual(["Barcelona", "Lisbon"]);

    const spain = buildLocationFilters(locations, { region: "Europe", country: "Spain" });
    expect(spain.cities).toEqual([{ value: "Barcelona", count: 4 }]);
  });

  it("drops a child filter that doesn't fit its parent, and fills in parents from a child", async () => {
    await seedPlaces();
    const locations = await store.listPlaceLocations(USER);
    // Switching to Asia while Spain / Barcelona were picked → shows all of Asia.
    expect(buildLocationFilters(locations, { region: "Asia", country: "Spain", city: "Barcelona" }).selection).toEqual({ region: "Asia" });
    // Picking a city or country on its own fills in the rows above it.
    expect(buildLocationFilters(locations, { city: "tokyo" }).selection).toEqual({ region: "Asia", country: "Japan", city: "Tokyo" });
    expect(buildLocationFilters(locations, { country: "Portugal" }).selection).toEqual({ region: "Europe", country: "Portugal" });
    // Unknown values are simply ignored.
    expect(buildLocationFilters(locations, { region: "Mars" }).selection).toEqual({});
  });

  it("safely upgrades an old database: adds the new columns and fills in country + region", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dlh-migrate-"));
    const file = path.join(dir, "old.db");
    try {
      // A database made by the previous version of the app (no region / country / booking columns).
      const old = new Database(file);
      old.exec(`CREATE TABLE saved_places (
        id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, name TEXT NOT NULL, city TEXT NOT NULL,
        category TEXT NOT NULL, rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), notes TEXT,
        maps_url TEXT, google_place_id TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
      const insert = old.prepare("INSERT INTO saved_places (user_id, name, city, category, rating, notes) VALUES (?, ?, ?, ?, ?, ?)");
      insert.run(USER, "Brasa del Born", "Barcelona", "restaurant", 5, "Keep this note");
      insert.run(USER, "Tasca do Rio", "Lisbon", "restaurant", 5, null);
      insert.run(USER, "Corner Café", "Smalltown", "cafe", 3, null);
      old.close();

      const upgraded = new SqliteStore(file);
      const places = await upgraded.listPlaces(USER);
      expect(places.map((p) => [p.name, p.country, p.region, p.notes])).toEqual([
        ["Brasa del Born", "Spain", "Europe", "Keep this note"],
        ["Tasca do Rio", "Portugal", "Europe", null],
        ["Corner Café", null, null, null], // unknown city: left for you to fill in
      ]);
      expect(places[0].bookingPlatform).toBeNull();
      upgraded.close();

      // Opening it again changes nothing and loses nothing.
      const again = new SqliteStore(file);
      expect((await again.listPlaces(USER)).length).toBe(3);
      expect(buildLocationFilters(await again.listPlaceLocations(USER), {}).unsorted).toBe(1);
      again.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("place search providers", () => {
  it("curated catalogue finds places by keyword and city, with country, region and cuisine", async () => {
    const results = await new DemoPlacesProvider().search("seafood", { city: "Lisbon" });
    expect(results.map((r) => r.name)).toContain("Cervejaria Ramiro");
    expect(results.every((r) => r.city === "Lisbon" && r.country === "Portugal" && r.region === "Europe")).toBe(true);
    const japanese = await new DemoPlacesProvider().search("japanese", { city: "Barcelona" });
    expect(japanese.map((r) => r.name)).toEqual(["Koy Shunka", "Robata", "Monster Sushi", "Carlota Akaneya"]);
    // Real restaurants: no made-up ratings or booking platforms.
    expect(japanese.every((r) => r.publicRating === null && r.bookingPlatform === null)).toBe(true);
  });

  it("uses Google Places only when it's switched on AND has a key", () => {
    expect(getPlacesProvider({}).id).toBe("demo");
    expect(getPlacesProvider({ PLACES_PROVIDER: "google" }).id).toBe("demo");
    expect(getPlacesProvider({ PLACES_PROVIDER: "google", GOOGLE_PLACES_API_KEY: "k" }).id).toBe("google");
  });

  it("Google Places adapter sends the key in a header and maps the response, including the country", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fakeFetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Response.json({
        places: [
          {
            id: "abc",
            displayName: { text: "Sea Shack" },
            formattedAddress: "Rua 1, 1100-001 Lisboa, Portugal",
            rating: 4.6,
            googleMapsUri: "https://maps.google.com/?cid=1",
            primaryType: "seafood_restaurant",
          },
        ],
      });
    }) as unknown as typeof fetch;

    const results = await new GooglePlacesProvider({ apiKey: "test-key", fetch: fakeFetch }).search("seafood", { city: "Lisbon" });
    expect(calls[0].url).toBe("https://places.googleapis.com/v1/places:searchText");
    expect((calls[0].init.headers as Record<string, string>)["X-Goog-Api-Key"]).toBe("test-key");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ textQuery: "seafood in Lisbon" });
    expect(results[0]).toMatchObject({
      name: "Sea Shack",
      city: "Lisbon",
      country: "Portugal",
      region: "Europe",
      category: "restaurant",
      googlePlaceId: "abc",
      publicRating: 4.6,
    });
    expect(categoryFromGoogleType("art_gallery")).toBe("museum");
    expect(categoryFromGoogleType("ski_resort")).toBe("ski_resort");
    expect(cityFromAddress("1 Main St, New York, NY 10001, USA")).toBe("New York");
    expect(cityFromAddress("Carrer 1, 08003 Barcelona, Spain")).toBe("Barcelona");
  });
});

// ---------------------------------------------------------------------------

describe("concierge: reading the request", () => {
  const cities = ["Barcelona", "Lisbon", "Tokyo", "New York"];
  const countries = ["Spain", "Portugal", "Japan", "United States"];

  it("understands the example request", () => {
    expect(parseReservationRequest("Find a top-rated spot in Barcelona for 2 people this Friday at 21:00", TODAY, cities)).toEqual({
      city: "Barcelona",
      country: null,
      restaurantName: null,
      cuisine: null,
      date: "2026-11-27",
      time: "21:00",
      partySize: 2,
      meal: null,
      keywords: [],
    });
  });

  it("understands words, am/pm and relative days", () => {
    const parsed = parseReservationRequest("Seafood dinner in lisbon for four tomorrow at 9pm", TODAY, cities);
    expect(parsed).toMatchObject({ city: "Lisbon", date: "2026-11-26", time: "21:00", partySize: 4, keywords: ["seafood"] });
    expect(parseReservationRequest("table for 3 at 8.30pm", TODAY, cities)).toMatchObject({ time: "20:30", partySize: 3 });
    expect(parseReservationRequest("dinner at 9", TODAY, cities).time).toBe("21:00");
  });

  it("works out dates", () => {
    const date = (text: string) => parseReservationRequest(text, TODAY, cities).date;
    expect(date("next Friday")).toBe("2026-12-04");
    expect(date("on wednesday")).toBe(TODAY);
    expect(date("3 December")).toBe("2026-12-03");
    expect(date("January 5th")).toBe("2027-01-05"); // already past this year → next year
    expect(date("2026-12-24")).toBe("2026-12-24");
    expect(date("this weekend")).toBe("2026-11-28");
    expect(date("somewhere nice")).toBeNull();
  });

  it("spots a restaurant you name, a country, and multi-word cities", () => {
    const parse = (text: string) => parseReservationRequest(text, TODAY, cities, countries);
    expect(parse("Find a table for 2 at Brasa del Born in Barcelona this Friday at 21:00").restaurantName).toBe("Brasa del Born");
    expect(parse("Book Circolo Popolare for 2 on Saturday at 21:00").restaurantName).toBe("Circolo Popolare");
    expect(parse("Dinner at La Taverna de Gràcia tonight").restaurantName).toBe("La Taverna de Gràcia");
    expect(parse("Book Friday at 21:00 in Barcelona").restaurantName).toBeNull();
    expect(parse("Somewhere nice for date night on Saturday")).toMatchObject({ restaurantName: null, city: null });
    expect(parse("dinner in Japan next Friday")).toMatchObject({ city: null, country: "Japan" });
    expect(parse("2 people in New York at 8pm")).toMatchObject({ city: "New York", time: "20:00", partySize: 2 });
  });
});

describe("concierge: calendar conflicts", () => {
  const busy = [{ id: 1, userId: USER, title: "Concert", category: "concert" as const, date: TODAY, startTime: "20:30", endTime: "22:30", location: null, notes: null, done: false, createdAt: "", external: null, bookingStatus: null }];

  it("spots overlaps and suggests the nearest free time", () => {
    expect(findConflicts(busy, "21:00")).toHaveLength(1);
    expect(findConflicts(busy, "18:00")).toHaveLength(0); // 18:00–20:00 ends before 20:30
    expect(suggestFreeTime(busy, "21:00")).toBe("22:30");
  });

  it("ignores items that are already done", () => {
    expect(findConflicts([{ ...busy[0], done: true }], "21:00")).toHaveLength(0);
  });
});

describe("table availability (demo provider)", () => {
  const restaurant = { key: "saved:1", name: "Brasa del Born", city: "Barcelona", platform: "thefork" as const };

  it("offers at least two free times within an hour of the request, the same every time", async () => {
    const provider = new DemoBookingProvider();
    const first = await provider.checkAvailability({ restaurant, date: "2026-11-27", time: "21:00", partySize: 2 });
    const again = await provider.checkAvailability({ restaurant, date: "2026-11-27", time: "21:00", partySize: 2 });
    expect(first).toEqual(again);
    expect(first.online).toBe(true);
    expect(first.slots.length).toBeGreaterThanOrEqual(2);
    expect(first.slots.every((t) => t >= "20:00" && t <= "22:00")).toBe(true);
    expect([...first.slots].sort()).toEqual(first.slots);
  });

  it("phone-only and unknown restaurants have no online tables", async () => {
    const provider = new DemoBookingProvider();
    for (const platform of ["phone", null] as const) {
      expect(await provider.checkAvailability({ restaurant: { ...restaurant, platform }, date: TODAY, time: "21:00", partySize: 2 })).toEqual({
        online: false,
        slots: [],
      });
    }
  });
});

describe("concierge: availability-first options (Demo AI)", () => {
  it("returns 5 options: your saved restaurants in the city first, then new ones, each with times to try", async () => {
    const { brasa, taverna, veggie, bar } = await seedPlaces();
    const result = await ask("Find a top-rated spot in Barcelona for 2 people this Friday at 21:00");
    if (!result.ok) throw new Error(result.message);
    expect(result).toMatchObject({ engine: "demo", date: "2026-11-27", time: "21:00", partySize: 2, city: "Barcelona", warnings: [] });
    expect(result.options).toHaveLength(5);
    expect(result.options.slice(0, 3).map((o) => o.placeId)).toEqual([brasa.id, taverna.id, veggie.id]);
    expect(result.options.slice(3).every((o) => o.source === "suggested")).toBe(true); // topped up with new places
    expect(result.options.map((o) => o.placeId)).not.toContain(bar.id); // bars aren't dinner reservations
    const [first] = result.options;
    expect(first).toMatchObject({ source: "saved", platform: "thefork", platformLabel: "TheFork", online: true, preferredSlot: "21:00", emailDraft: null });
    expect(first.slots).toEqual(["20:00", "20:30", "21:00", "21:30", "22:00"]);
    expect(result.calendarNote).toContain("free");
  });

  it("offers the email / phone fallback ONLY when there's no online booking", async () => {
    await seedPlaces();
    const result = await ask("Barcelona this Friday at 21:00 for 2");
    if (!result.ok) throw new Error(result.message);
    for (const option of result.options) {
      expect(option.emailDraft === null).toBe(option.online);
      if (option.online) expect(option.slots.length).toBeGreaterThan(0);
    }
    const veggie = result.options.find((o) => o.name === "Casa Verdura")!;
    expect(veggie).toMatchObject({ online: false, slots: [], platformLabel: "Phone / Email only", phone: "+34 000 000 101" });
    expect(veggie.emailDraft).toMatchObject({ to: "hola@casaverdura.example" });
    expect(veggie.emailDraft!.body).toContain("table for 2 people");
    expect(veggie.emailDraft!.mailto.startsWith("mailto:hola@casaverdura.example?subject=")).toBe(true);
  });

  it("hides time slots that clash with your planner", async () => {
    await seedPlaces();
    await store.insertPlannerItem(USER, item({ title: "Board games", category: "friends", date: "2026-11-27", startTime: "20:00", endTime: "22:00" }));
    const result = await ask("Barcelona this Friday at 21:00");
    if (!result.ok) throw new Error(result.message);
    const brasa = result.options[0];
    expect(brasa.slots).toEqual(["22:00"]); // 20:00–21:30 all overlap the game night
    expect(brasa.hiddenSlots).toEqual(["20:00", "20:30", "21:00", "21:30"]);
    expect(brasa.preferredSlot).toBe("22:00");
    expect(result.warnings[0]).toContain("Board games");
    // A phone-only place asks for the nearest free time instead.
    expect(result.options.find((o) => !o.online)?.requestTime).toBe("22:00");
  });

  it("puts a restaurant you name first", async () => {
    const { taverna } = await seedPlaces();
    const result = await ask("Find a table for 2 at La Taverna in Barcelona this Friday at 21:00");
    if (!result.ok) throw new Error(result.message);
    expect(result.options[0]).toMatchObject({ placeId: taverna.id, platformLabel: "Reserve with Google" });
    expect(result.options[0].reasons[0]).toBe("You asked for this place.");
  });

  it("a restaurant we don't know gets the email / phone fallback, with a clear notice", async () => {
    await seedPlaces();
    const result = await ask("Book Trattoria Inventata for 2 on Saturday at 21:00");
    if (!result.ok) throw new Error(result.message);
    expect(result.options[0]).toMatchObject({ source: "requested", name: "Trattoria Inventata", online: false, placeId: null });
    expect(result.options[0].emailDraft?.to).toBeNull();
    expect(result.notices[0]).toContain("don't know “Trattoria Inventata”");
  });

  it("finds a named real restaurant in the curated list, without inventing its availability", async () => {
    await seedPlaces();
    const result = await ask("Book Circolo Popolare for 2 on Saturday at 21:00");
    if (!result.ok) throw new Error(result.message);
    expect(result.options[0]).toMatchObject({
      source: "suggested",
      name: "Circolo Popolare",
      city: "London",
      country: "United Kingdom",
      online: false,
      slots: [],
      platformLabel: "How to book: not saved",
    });
    expect(result.options[0].mapsLink).toContain("Circolo%20Popolare");
  });

  it("“japanese restaurant for 5 people tomorrow in barcelona” returns Japanese places, not your tapas bars", async () => {
    const { brasa, taverna, veggie } = await seedPlaces();
    const result = await ask("japanese restaurant for 5 people tomorrow in barcelona");
    if (!result.ok) throw new Error(result.message);
    expect(result).toMatchObject({ city: "Barcelona", date: "2026-11-26", partySize: 5 });
    const names = result.options.map((o) => o.name);
    // Every Japanese place the (offline) search knows in Barcelona; with Google there are many more, up to 5.
    expect(names).toEqual(["Koy Shunka", "Robata", "Monster Sushi", "Carlota Akaneya"]);
    expect(result.options.map((o) => o.placeId)).not.toContain(brasa.id);
    expect(result.options.map((o) => o.placeId)).not.toContain(taverna.id);
    expect(result.options.map((o) => o.placeId)).not.toContain(veggie.id);
    expect(result.options[0].reasons[0]).toContain("Japanese");

    // A saved place that DOES serve Japanese food in Barcelona comes first.
    const sushi = await store.insertPlace(USER, place({ name: "Sushi Mar Barceloneta", city: "Barcelona", notes: "Sushi and seafood", bookingPlatform: "sevenrooms" }));
    const again = await ask("japanese restaurant for 5 people tomorrow in barcelona");
    if (!again.ok) throw new Error(again.message);
    expect(again.options[0]).toMatchObject({ placeId: sushi.id, online: true });
    expect(again.options.map((o) => o.name)).toEqual(["Sushi Mar Barceloneta", "Koy Shunka", "Robata", "Monster Sushi", "Carlota Akaneya"]);
  });

  it("shows price range and reviews: real ones from Google, clearly-labelled AI estimates, or a link to Maps", async () => {
    await store.insertPlace(USER, place({ name: "Brasa del Born", city: "Barcelona", rating: 5, bookingPlatform: "thefork", priceRange: "$$$" }));
    const curated = await ask("japanese restaurant for 5 people tomorrow in barcelona");
    if (!curated.ok) throw new Error(curated.message);
    expect(curated.options[0]).toMatchObject({ name: "Koy Shunka", priceRange: "$$$$", reviews: null }); // no made-up ratings
    const saved = await ask("Barcelona friday at 21:00");
    expect(saved.ok && saved.options[0]).toMatchObject({ name: "Brasa del Born", priceRange: "$$$" });

    // From Google Places: the real rating and number of reviews.
    const google = {
      id: "demo" as const,
      label: "Google Places",
      search: async () => [
        {
          name: "Sushi Real", region: "Europe", country: "Spain", city: "Barcelona", category: "restaurant" as const,
          description: "japanese restaurant", address: null, mapsUrl: null, googlePlaceId: "g1", publicRating: 4.7,
          reviewCount: 1240, priceRange: "$$" as const, bookingPlatform: null, bookingUrl: null, phone: null, email: null,
        },
      ],
    };
    const fromGoogle = await ask("sushi in Barcelona tonight", { places: google });
    expect(fromGoogle.ok && fromGoogle.options[0]).toMatchObject({
      name: "Sushi Real",
      priceRange: "$$",
      reviews: { rating: 4.7, count: 1240, source: "Google", estimate: false },
    });

    // From an AI: labelled as an estimate.
    const llm: LlmClient = {
      id: "gemini",
      label: "Gemini",
      generateJson: async () => ({
        choices: [], date: "2026-11-26", time: "21:00", partySize: 5, restaurantName: "",
        suggestions: [{ name: "Can Kenji", reason: "Cosy izakaya.", priceRange: "$$", rating: 4.5 }],
      }),
    };
    const fromAi = await ask("japanese restaurant for 5 people tomorrow in barcelona", { llm, engine: "gemini" });
    expect(fromAi.ok && fromAi.options[0]).toMatchObject({
      name: "Can Kenji",
      priceRange: "$$",
      reviews: { rating: 4.5, count: null, source: "Gemini", estimate: true },
    });
  });

  it("filters by other cuisines too, and never pads with unrelated places", async () => {
    await seedPlaces();
    const italian = await ask("italian dinner in Barcelona on Friday");
    expect(italian.ok && italian.options.map((o) => o.name)).toEqual(["Xemei", "Bacaro"]);
    const seafood = await ask("seafood in Lisbon tomorrow for 3");
    expect(seafood.ok && seafood.options.map((o) => o.name)).toEqual(["Mar Azul", "Cervejaria Ramiro"]);
    const none = await ask("mexican food in Lisbon tonight");
    expect(none).toMatchObject({ ok: false });
    expect(!none.ok && none.message).toContain("Mexican restaurants in Lisbon");
  });

  it("tops up with place-search suggestions when you've saved fewer than 3 restaurants there", async () => {
    const { izakaya } = await seedPlaces();
    const result = await ask("Dinner in Tokyo for 2 next Friday at 20:00");
    if (!result.ok) throw new Error(result.message);
    expect(result.options[0]).toMatchObject({ placeId: izakaya.id, source: "saved", country: "Japan" });
    const suggested = result.options.filter((o) => o.source === "suggested");
    expect(suggested.map((o) => o.name)).toEqual(["Gonpachi Nishi-Azabu", "Ichiran Shibuya"]);
    expect(suggested[0]).toMatchObject({ online: false, platform: null, platformLabel: "How to book: not saved" });
    expect(suggested[0].reasons[0]).toContain("Japanese · izakaya");
  });

  it("understands a country and asks you to save restaurants first", async () => {
    await seedPlaces();
    const japan = await ask("dinner in Japan on Friday");
    expect(japan.ok && japan.options.map((o) => o.name)).toEqual(["Izakaya Hoshi"]);
    store.db.exec("DELETE FROM saved_places");
    expect(await ask("dinner tonight")).toMatchObject({ ok: false });
  });

  it("links to the saved booking page, or to a search when there isn't one", () => {
    const base = { name: "Brasa", city: "Barcelona", mapsLink: "https://www.google.com/maps/search/?api=1&query=Brasa" };
    expect(bookingLinkFor({ ...base, bookingPlatform: "thefork", bookingUrl: "https://www.thefork.com/restaurant/brasa" })).toEqual({
      url: "https://www.thefork.com/restaurant/brasa",
      direct: true,
    });
    expect(bookingLinkFor({ ...base, bookingPlatform: "thefork", bookingUrl: null }).url).toContain("google.com/search?q=Brasa%20Barcelona%20TheFork");
    expect(bookingLinkFor({ ...base, bookingPlatform: "google", bookingUrl: null })).toEqual({ url: base.mapsLink, direct: false });
    expect(bookingLinkFor({ ...base, bookingPlatform: "google", bookingUrl: "javascript:alert(1)" }).direct).toBe(false);
  });

  it("builds a safe, pre-filled reservation email", () => {
    const email = buildReservationEmail({ restaurant: "Tasca do Rio", email: "reservas@tascadorio.example", date: "2026-11-27", time: "21:00", partySize: 4 });
    expect(email.subject).toBe("Table request: 4 people, Friday 27 November at 21:00");
    expect(email.mailto).toContain("subject=Table%20request%3A%204%20people");
    expect(email.mailto).not.toContain(" ");
    expect(buildReservationEmail({ restaurant: "X", email: "bad address<script>", date: TODAY, time: "20:00", partySize: 1 }).to).toBeNull();
  });
});

describe("concierge: switching AI providers", () => {
  const env = { ANTHROPIC_API_KEY: "a", OPENAI_API_KEY: "o", GEMINI_API_KEY: "g" };

  it("uses the provider picked in the switcher, with its key", () => {
    expect(resolveConciergeEngine("demo", "claude", { env })).toEqual({ provider: "demo", llm: null });
    expect(resolveConciergeEngine("claude", "demo", { env }).llm).toBeInstanceOf(ClaudeClient);
    expect(resolveConciergeEngine("openai", "demo", { env }).llm).toBeInstanceOf(OpenAiClient);
    expect(resolveConciergeEngine("gemini", "demo", { env }).llm).toBeInstanceOf(GeminiClient);
  });

  it("falls back to the saved setting for unknown values, and to no client without a key", () => {
    expect(resolveConciergeEngine("skynet", "gemini", { env }).provider).toBe("gemini");
    expect(resolveConciergeEngine(null, "openai", { env: {} })).toEqual({ provider: "openai", llm: null });
    // A key saved in the browser works even without .env.local.
    expect(resolveConciergeEngine("claude", "demo", { env: {}, browserKey: "from-browser" }).llm?.id).toBe("claude");
  });

  it("without a key, Demo AI answers and says so", async () => {
    await seedPlaces();
    const result = await ask("Barcelona friday", { llm: null, engine: "openai" });
    expect(result.ok && result.engine).toBe("demo");
    expect(result.notices[0]).toBe("OpenAI needs an API key (add one in Settings), so here are picks from your saved places.");
  });
});

describe("concierge: with a real AI provider (faked)", () => {
  const fakeLlm = (answer: unknown, id: LlmClient["id"] = "claude"): LlmClient => ({
    id,
    label: id === "claude" ? "Claude" : id === "openai" ? "OpenAI" : "Gemini",
    generateJson: async () => {
      if (answer instanceof Error) throw answer;
      return answer;
    },
  });

  it("uses the AI's ranking and details, but availability still comes from the booking provider", async () => {
    const { taverna, brasa } = await seedPlaces();
    for (const id of ["claude", "openai", "gemini"] as const) {
      const llm = fakeLlm(
        {
          choices: [{ placeId: taverna.id, reason: "Great for groups." }],
          date: "2026-11-28",
          time: "20:30",
          partySize: 4,
          restaurantName: "",
          suggestions: [],
        },
        id,
      );
      const result = await ask("tapas with friends in Barcelona on Saturday", { llm, engine: id });
      if (!result.ok) throw new Error(result.message);
      expect(result).toMatchObject({ engine: id, date: "2026-11-28", time: "20:30", partySize: 4 });
      expect(result.options[0]).toMatchObject({ placeId: taverna.id, reasons: ["Great for groups."], preferredSlot: "20:30" });
      // Topped up with other tapas places, never the grilled-fish restaurant.
      expect(result.options.map((o) => o.placeId)).not.toContain(brasa.id);
      expect(result.options.slice(1).map((o) => o.name)).toEqual(["El Xampanyet", "Quimet & Quimet", "Bar Cañete"]);
    }
  });

  it("keeps the AI's real-restaurant suggestions but drops saved places that don't fit the cuisine", async () => {
    const { brasa } = await seedPlaces();
    const llm = fakeLlm(
      {
        choices: [{ placeId: brasa.id, reason: "Top rated." }], // a grill is not Japanese → dropped
        date: "2026-11-26",
        time: "21:00",
        partySize: 5,
        restaurantName: "",
        suggestions: [
          { name: "Koy Shunka", reason: "Famous omakase counter.", priceRange: "$$$$", rating: 0 },
          { name: "Can Kenji", reason: "Cosy Japanese-Mediterranean izakaya.", priceRange: "", rating: 4.4 },
        ],
      },
      "gemini",
    );
    const result = await ask("japanese restaurant for 5 people tomorrow in barcelona", { llm, engine: "gemini" });
    if (!result.ok) throw new Error(result.message);
    expect(result.options.map((o) => o.name)).toEqual(["Koy Shunka", "Can Kenji", "Robata", "Monster Sushi", "Carlota Akaneya"]);
    expect(result.options[0]).toMatchObject({ source: "suggested", reasons: ["Famous omakase counter.", "Recommended by Gemini · check the details on Maps."] });
    expect(result.options[1]).toMatchObject({ city: "Barcelona", country: "Spain", online: false }); // not in our list: no invented times
  });

  it("ignores made-up restaurants and falls back to Demo AI", async () => {
    const { brasa } = await seedPlaces();
    const llm = fakeLlm({ choices: [{ placeId: 9999, reason: "?" }], date: "x", time: "y", partySize: 2, restaurantName: "" });
    const result = await ask("Barcelona friday", { llm });
    expect(result.ok && result.options[0].placeId).toBe(brasa.id);
    expect(result.ok && result.engine).toBe("demo");
    expect(result.notices[0]).toBe("Claude's answer couldn't be used, so here are picks from your saved places.");
  });

  it("falls back to Demo AI when the provider fails", async () => {
    await seedPlaces();
    const llm = fakeLlm(new LlmError("auth", "Claude rejected the API key (check it in Settings)."));
    const result = await ask("Barcelona friday", { llm });
    expect(result.ok).toBe(true);
    expect(result.notices[0]).toBe("Claude didn't accept the API key (check it in Settings), so here are picks from your saved places.");
  });

  it("never shows raw HTTP status codes when a provider fails", async () => {
    await seedPlaces();
    for (const status of [404, 500, 503]) {
      const failing = (async () => new Response("{}", { status })) as unknown as typeof fetch;
      const llm = new GeminiClient({ apiKey: "g-secret", fetch: failing });
      const result = await ask("Barcelona friday", { llm, engine: "gemini" });
      expect(result.ok).toBe(true);
      expect(result.notices.join(" ")).not.toMatch(/HTTP|\b\d{3}\b|g-secret/);
      expect(result.notices[0]).toMatch(/^Gemini (couldn't answer just now|is busy right now)/);
    }
  });
});

describe("concierge: adding it to the planner", () => {
  it("a booked table becomes a dinner in the planner", async () => {
    const { brasa } = await seedPlaces();
    const result = reservationToPlannerItem(brasa, { date: "2026-11-27", time: "21:00", partySize: "2", status: "booked", platform: "thefork" });
    if (!result.ok) throw new Error(result.error);
    expect(result.value).toMatchObject({
      title: "Dinner at Brasa del Born",
      category: "dinner",
      date: "2026-11-27",
      startTime: "21:00",
      endTime: "23:00",
      location: "Brasa del Born, Barcelona",
    });
    expect(result.value.notes).toContain("Booked via TheFork for 2 people");
  });

  it("“+ Add to Planner” saves a recommended restaurant in one click, marked not booked yet", async () => {
    await seedPlaces();
    const result = await ask("japanese restaurant for 5 people tomorrow in barcelona");
    if (!result.ok) throw new Error(result.message);
    const koy = result.options[0];
    // The quick-add button sends the option's name/city, the date, the suggested time and status "planned".
    const item = reservationToPlannerItem(
      { name: koy.name, city: koy.city, country: koy.country, mapsUrl: null },
      { date: result.date, time: koy.preferredSlot ?? koy.requestTime, partySize: result.partySize, status: "planned", platform: koy.platform ?? "" },
    );
    if (!item.ok) throw new Error(item.error);
    expect(item.value).toMatchObject({ title: "Dinner at Koy Shunka", category: "dinner", date: "2026-11-26", startTime: "21:00", location: "Koy Shunka, Barcelona" });
    expect(item.value.notes).toContain("Planned for 5 people: not booked yet");
    await store.insertPlannerItem(USER, item.value);
    expect((await store.listPlannerItems(USER, { category: "dinner" })).map((i) => i.title)).toContain("Dinner at Koy Shunka");
  });

  it("an email / phone request is saved as waiting for the restaurant", () => {
    const result = reservationToPlannerItem(
      { name: "Circolo Popolare", city: "", mapsUrl: null },
      { date: "2026-11-28", time: "21:00", partySize: 2, status: "requested", platform: "" },
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.value.location).toBe("Circolo Popolare");
    expect(result.value.notes).toContain("waiting for the restaurant to confirm");
  });

  it("rejects bad input", async () => {
    const { brasa } = await seedPlaces();
    const ok = { date: TODAY, time: "21:00", partySize: 2, status: "booked" };
    expect(reservationToPlannerItem(brasa, { ...ok, date: "nope" }).ok).toBe(false);
    expect(reservationToPlannerItem(brasa, { ...ok, time: "25:00" }).ok).toBe(false);
    expect(reservationToPlannerItem(brasa, { ...ok, partySize: 0 }).ok).toBe(false);
    expect(reservationToPlannerItem(brasa, { ...ok, status: "maybe" }).ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------

describe("AI provider adapters (no real network calls)", () => {
  const request = { system: "sys", prompt: "hi", schema: { type: "object" }, schemaName: "demo" };

  it("picks a provider only when a key exists", () => {
    expect(createLlmClient("demo", { env: {} })).toBeNull();
    expect(createLlmClient("claude", { env: {} })).toBeNull();
    expect(createLlmClient("claude", { env: { ANTHROPIC_API_KEY: "  " } })).toBeNull();
    expect(createLlmClient("claude", { env: { ANTHROPIC_API_KEY: "k" } })?.id).toBe("claude");
    expect(createLlmClient("openai", { browserKey: "k", env: {} })?.id).toBe("openai");
    expect(hasServerKey("gemini", { GEMINI_API_KEY: "k" })).toBe(true);
  });

  it("Claude: sends structured-output settings and reads the JSON reply", async () => {
    let sent: Record<string, unknown> = {};
    const messages = {
      create: async (params: Record<string, unknown>) => {
        sent = params;
        return { stop_reason: "end_turn", content: [{ type: "text", text: '{"placeId": 1}' }] };
      },
    };
    const client = new ClaudeClient({ apiKey: "k", messages: messages as never });
    expect(await client.generateJson(request)).toEqual({ placeId: 1 });
    expect(sent).toMatchObject({
      model: "claude-opus-5-5",
      system: "sys",
      output_config: { effort: "low", format: { type: "json_schema", schema: { type: "object" } } },
      fallbacks: "default",
    });
  });

  it("Claude: a refusal becomes a friendly error", async () => {
    const messages = { create: async () => ({ stop_reason: "refusal", content: [] }) };
    const client = new ClaudeClient({ apiKey: "k", messages: messages as never });
    await expect(client.generateJson(request)).rejects.toMatchObject({ kind: "refusal" });
  });

  it("OpenAI: reads the reply, and a 401 never echoes the key", async () => {
    const ok = (async () =>
      Response.json({ choices: [{ message: { content: '{"placeId": 2}' } }] })) as unknown as typeof fetch;
    expect(await new OpenAiClient({ apiKey: "sk-secret", fetch: ok }).generateJson(request)).toEqual({ placeId: 2 });

    const denied = (async () => new Response("no", { status: 401 })) as unknown as typeof fetch;
    const error = (await new OpenAiClient({ apiKey: "sk-secret", fetch: denied })
      .generateJson(request)
      .catch((e: unknown) => e)) as LlmError;
    expect(error).toBeInstanceOf(LlmError);
    expect(error.kind).toBe("auth");
    expect(error.message).not.toContain("sk-secret");
  });

  it("Gemini: official generateContent endpoint, structured JSON output, key in a header", async () => {
    let url = "";
    let headers: Record<string, string> = {};
    let body: Record<string, unknown> = {};
    const fakeFetch = (async (u: string, init: RequestInit) => {
      url = u;
      headers = init.headers as Record<string, string>;
      body = JSON.parse(String(init.body));
      return Response.json({ candidates: [{ content: { parts: [{ text: '```json\n{"placeId": 3}\n```' }] } }] });
    }) as unknown as typeof fetch;
    expect(await new GeminiClient({ apiKey: "g-secret", fetch: fakeFetch }).generateJson(request)).toEqual({ placeId: 3 });
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect(url).not.toContain("g-secret");
    expect(headers["x-goog-api-key"]).toBe("g-secret");
    expect(body).toEqual({
      systemInstruction: { parts: [{ text: "sys" }] },
      contents: [{ role: "user", parts: [{ text: "hi" }] }],
      generationConfig: { responseMimeType: "application/json", responseJsonSchema: { type: "object" }, thinkingConfig: { thinkingLevel: "low" } },
    });
  });

  it("Gemini: a retired (404) or overloaded (503) model falls through to the next one", async () => {
    const urls: string[] = [];
    const statuses = [404, 503, 200];
    const fakeFetch = (async (u: string) => {
      urls.push(u);
      const status = statuses.shift()!;
      return status === 200
        ? Response.json({ candidates: [{ content: { parts: [{ text: '{"ok": true}' }] } }] })
        : new Response("{}", { status });
    }) as unknown as typeof fetch;
    expect(await new GeminiClient({ apiKey: "k", model: "gemini-2.5-flash", fetch: fakeFetch }).generateJson(request)).toEqual({ ok: true });
    expect(urls.map((u) => u.split("/models/")[1])).toEqual([
      "gemini-2.5-flash:generateContent",
      "gemini-3.5-flash-lite:generateContent",
      "gemini-flash-lite-latest:generateContent",
    ]);
  });

  it("OpenAI: an unknown model (404) falls back to gpt-4o-mini", async () => {
    const models: string[] = [];
    const fakeFetch = (async (_u: string, init: RequestInit) => {
      const model = JSON.parse(String(init.body)).model;
      models.push(model);
      return model === "gpt-4o-mini"
        ? Response.json({ choices: [{ message: { content: '{"ok": 1}' } }] })
        : new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;
    expect(await new OpenAiClient({ apiKey: "k", fetch: fakeFetch }).generateJson(request)).toEqual({ ok: 1 });
    expect(models).toEqual(["gpt-5-mini", "gpt-4o-mini"]);
  });
});

// ---------------------------------------------------------------------------

describe("settings", () => {
  it("returns defaults until something is saved, then remembers changes", async () => {
    expect(await store.getSettings(USER)).toMatchObject({ llmProvider: "demo", alertInApp: true, alertDaysAhead: 7, calendarToken: null });
    await store.updateSettings(USER, { llmProvider: "gemini", alertBrowser: true });
    expect(await store.getSettings(USER)).toMatchObject({ llmProvider: "gemini", alertBrowser: true, alertInApp: true });
    expect((await store.getSettings(OTHER)).llmProvider).toBe("demo");
  });

  it("finds the user from their calendar feed token", async () => {
    const token = "a".repeat(32);
    await store.updateSettings(USER, { calendarToken: token });
    expect(await store.findUserIdByCalendarToken(token)).toBe(USER);
    expect(await store.findUserIdByCalendarToken("b".repeat(32))).toBeNull();
    expect(await store.findUserIdByCalendarToken("")).toBeNull();
    expect(isPlausibleToken(token)).toBe(true);
    expect(isPlausibleToken("../../etc/passwd")).toBe(false);
  });
});

describe("alerts", () => {
  it("shows reminders within the chosen window, plus overdue bills", async () => {
    await store.insertPlannerItem(USER, item({ title: "Pay rent", category: "bills", date: "2026-11-22" })); // overdue
    await store.insertPlannerItem(USER, item({ title: "Dentist", category: "medical", date: TODAY, startTime: "09:30" }));
    await store.insertPlannerItem(USER, item({ title: "Ana's birthday", category: "birthday", date: "2026-11-28" }));
    await store.insertPlannerItem(USER, item({ title: "Groceries", category: "groceries", date: TODAY })); // not an alert type
    await store.insertPlannerItem(USER, item({ title: "Far away trip", category: "trip", date: "2026-12-20" })); // too far

    const alerts = await getAlerts(store, USER, TODAY, 7);
    expect(alerts.map((a) => [a.item.title, a.urgency])).toEqual([
      ["Pay rent", "overdue"],
      ["Dentist", "today"],
      ["Ana's birthday", "later"],
    ]);

    const digest = buildEmailDigest(alerts, { email: USER, today: TODAY, settings: await store.getSettings(USER) });
    expect(digest.subject).toContain("3 reminders");
    expect(digest.text).toContain("⚠️ Overdue");
    expect(digest.text).toContain("Dentist");
  });
});

describe("calendar export (.ics)", () => {
  const base = { id: 7, userId: USER, location: null, notes: null, done: false, createdAt: "", external: null, bookingStatus: null };
  const now = new Date("2026-11-25T08:00:00Z");

  it("writes timed and all-day events in the standard format", () => {
    const ics = buildIcs(
      [
        { ...base, title: "Dinner at Brasa, Born", category: "dinner", date: "2026-11-27", startTime: "21:00", endTime: null, location: "Brasa; Barcelona" },
        { ...base, id: 8, title: "Pay rent", category: "bills", date: "2026-11-29", startTime: null, endTime: null },
        { ...base, id: 9, title: "Late show", category: "concert", date: "2026-11-30", startTime: "23:00", endTime: null },
      ],
      { includeAlarms: true, now },
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).not.toMatch(/[^\r]\n/); // every line ends with CRLF
    expect(ics).toContain("UID:dlh-planner-7@daily-life-hub");
    expect(ics).toContain("DTSTAMP:20261125T080000Z");
    expect(ics).toContain("DTSTART:20261127T210000\r\nDTEND:20261127T230000"); // dinners default to 2 hours
    expect(ics).toContain("SUMMARY:Dinner at Brasa\\, Born");
    expect(ics).toContain("LOCATION:Brasa\\; Barcelona");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261129\r\nDTEND;VALUE=DATE:20261130");
    expect(ics).toContain("DTEND:20261201T020000"); // a 3-hour concert crosses midnight
    expect(ics).toContain("TRIGGER:-PT15H"); // bill reminder the day before
    expect(ics).toContain("TRIGGER:-PT2H");
  });

  it("uses the time zone when one is set", () => {
    const ics = buildIcs([{ ...base, title: "Call", category: "personal", date: "2026-11-27", startTime: "10:00", endTime: "10:30" }], {
      timeZone: "Europe/Madrid",
      now,
    });
    expect(ics).toContain("DTSTART;TZID=Europe/Madrid:20261127T100000");
    expect(ics).toContain("X-WR-TIMEZONE:Europe/Madrid");
  });

  it("escapes text and folds long lines at 75 bytes", () => {
    expect(escapeText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
    const folded = foldLine(`DESCRIPTION:${"é".repeat(60)}`);
    const encoder = new TextEncoder();
    for (const line of folded.split("\r\n")) expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(`DESCRIPTION:${"é".repeat(60)}`);
  });
});
