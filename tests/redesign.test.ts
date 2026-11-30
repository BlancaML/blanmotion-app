// The Places / Ideas / Planner redesign: fridge recipes that never come back empty, ❤️ Favourite Places vs ✨ Wishlist,
// the map's coordinates, the new 📚 Readings and 🥾 Outdoor & Nature categories, Ideas → Wishlist / Planner, and "Coming up".

import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CATEGORIES, getCategory, isCategoryId } from "@/lib/categories";
import { DEFAULT_RECOMMENDATIONS } from "@/lib/data/defaults";
import { SqliteStore } from "@/lib/data/sqlite";
import { SupabaseStore, isMissingStatusColumn, toPlace } from "@/lib/data/supabase";
import type { NewSavedPlace, Recommendation } from "@/lib/data/types";
import { KNOWN_COUNTRIES } from "@/lib/geo";
import { buildMapData, cityCoords, countryCoords, placeCoords } from "@/lib/geo-coords";
import { bookTitleAuthor, datePresets, defaultIdeaCategory, ideaLocation, ideaToPlannerItems, ideaToWishlistPlace, plannerChoicesFor, withoutDuplicates } from "@/lib/ideas";
import { GEMINI_DEFAULT_MODEL, GEMINI_FALLBACK_MODELS } from "@/lib/integrations/llm/gemini";
import { LlmError, type LlmClient } from "@/lib/integrations/llm/types";
import { validateNewPlace } from "@/lib/places";
import { placesHref } from "@/lib/places-url";
import { ingredientKind, quickRecipesFrom } from "@/lib/quick-recipes";
import { ingredientKey, validateRecipe } from "@/lib/recipes";
import { ensureUserSetup, getComingUp } from "@/lib/services/dashboard";
import { FRIDGE_INSTRUCTIONS, localFridgeRecipes, suggestFromFridge } from "@/lib/services/meals";
import { GLOBAL_PLACES } from "../scripts/data/global-places";

const USER = "test@example.com";
const TODAY = "2026-11-29";

const fakeLlm = (answer: unknown, seen?: { system: string; prompt: string }[]): LlmClient => ({
  id: "gemini",
  label: "Gemini",
  generateJson: async (req) => {
    seen?.push({ system: req.system, prompt: req.prompt });
    if (answer instanceof Error) throw answer;
    return answer;
  },
});

const aiRecipe = (title: string) => ({
  title,
  description: "Tasty.",
  tag: "Quick",
  prepMinutes: 5,
  cookMinutes: 10,
  difficulty: "Easy",
  servings: 2,
  ingredients: [
    { name: "eggs", quantity: "3" },
    { name: "olive oil", quantity: "1 tbsp" },
  ],
  steps: ["Cook."],
});

const idea = (over: Partial<Recommendation>): Pick<Recommendation, "kind" | "title" | "description" | "tag"> => ({
  kind: "place",
  title: "Lisbon, Portugal",
  description: "Trams and pastéis de nata.",
  tag: "City break",
  ...over,
});

// ---------------------------------------------------------------------------

describe("Suggest Recipes from My Fridge: some ingredients, never 0 results", () => {
  it("tells the AI it doesn't need every ingredient: 3–4 everyday recipes from 2–4 of them + pantry staples", async () => {
    const seen: { system: string; prompt: string }[] = [];
    await suggestFromFridge(["Eggs", "Spinach", "Feta", "Rice", "Chicken"], { llm: fakeLlm({ recipes: [aiRecipe("A"), aiRecipe("B"), aiRecipe("C")] }, seen) });
    expect(FRIDGE_INSTRUCTIONS).toContain("You do NOT need to use all the user's ingredients.");
    expect(FRIDGE_INSTRUCTIONS).toContain("using just 2–4 of the selected ingredients together with basic pantry staples (olive oil, salt, pepper, water)");
    expect(seen[0].prompt).toContain(FRIDGE_INSTRUCTIONS);
    expect(seen[0].prompt).toContain("Return exactly 4 recipes.");
    expect(seen[0].prompt).not.toMatch(/at least 3 of them/);
  });

  it("works from a single ingredient", async () => {
    const seen: { system: string; prompt: string }[] = [];
    await suggestFromFridge(["Eggs"], { llm: fakeLlm({ recipes: [aiRecipe("Omelette")] }, seen) });
    expect(seen[0].prompt).toMatch(/only selected one ingredient/);
    for (const one of ["Eggs", "Pasta", "Rice", "Bread", "Avocado", "Chicken", "Mushrooms", "Butter", "Soy sauce", "Dragon fruit"]) {
      const result = await suggestFromFridge([one]);
      expect(result.ok, one).toBe(true);
      expect(result.ok && result.recipes.length, one).toBeGreaterThanOrEqual(3);
    }
  });

  it("never returns 0 recipes: AI off, AI failing, or AI sending too few", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fridges = [["Tofu"], ["Cucumber", "Lemon"], ["Coconut milk", "Peppers", "Chickpeas"], ["Kimchi", "Seaweed"]];
    for (const fridge of fridges) {
      const plain = await suggestFromFridge(fridge);
      expect(plain.ok && plain.recipes.length, fridge.join()).toBeGreaterThanOrEqual(3);
      const failed = await suggestFromFridge(fridge, { llm: fakeLlm(new LlmError("auth", "nope")) });
      expect(failed.ok && failed.recipes.length).toBeGreaterThanOrEqual(3);
      expect(failed.ok && failed.notice).toMatch(/didn't accept the API key/);
    }
    const tooFew = await suggestFromFridge(["Eggs", "Bread"], { llm: fakeLlm({ recipes: [aiRecipe("Egg toast")] }) });
    expect(tooFew.ok && tooFew.recipes.map((r) => r.source)).toEqual(["ai", "quick", "quick", "quick"]); // topped up to 4
    vi.restoreAllMocks();
  });

  it("quick recipes use 1–4 of your ingredients plus staples, and survive the server's re-check", () => {
    const fridge = ["Eggs", "Spinach", "Tomatoes", "Feta", "Pasta", "Rice", "Chicken", "Bread"];
    const recipes = quickRecipesFrom(fridge, 4);
    expect(recipes).toHaveLength(4);
    const keys = fridge.map(ingredientKey);
    for (const r of recipes) {
      const fromFridge = r.ingredients.filter((i) => !i.staple);
      expect(fromFridge.length).toBeGreaterThanOrEqual(1);
      expect(fromFridge.length).toBeLessThanOrEqual(4);
      expect(fromFridge.every((i) => keys.includes(ingredientKey(i.name)))).toBe(true);
      expect(r.ingredients.filter((i) => i.staple).map((i) => i.name)).toEqual(["olive oil", "salt and black pepper"]);
      expect(validateRecipe(JSON.parse(JSON.stringify(r)), "quick")).toMatchObject({ title: r.title, source: "quick" });
    }
    expect(new Set(recipes.map((r) => r.title)).size).toBe(4);
    expect(ingredientKind("Soy sauce")).toBe("sauce");
    expect(ingredientKind("Sweet potatoes")).toBe("veg");
    expect(localFridgeRecipes(["Eggs", "Spinach", "Feta"])[0].title).toBe("Spinach & feta omelette"); // the recipe book still comes first
  });

  it("Gemini defaults to an active model and falls back cleanly", () => {
    expect(GEMINI_DEFAULT_MODEL).toMatch(/^gemini-/);
    expect(GEMINI_FALLBACK_MODELS).toContain("gemini-flash-latest");
    expect(GEMINI_FALLBACK_MODELS).not.toContain(GEMINI_DEFAULT_MODEL);
  });
});

// ---------------------------------------------------------------------------

describe("new Planner categories", () => {
  it("📚 Readings and 🥾 Outdoor & Nature", () => {
    expect(getCategory("readings")).toMatchObject({ label: "Readings", icon: "📚" });
    expect(getCategory("outdoor")).toMatchObject({ label: "Outdoor & Nature", icon: "🥾" });
    expect(isCategoryId("readings") && isCategoryId("outdoor")).toBe(true);
    expect(getCategory("dinner").label).toBe("Restaurants");
    expect(new Set(CATEGORIES.map((c) => c.id)).size).toBe(CATEGORIES.length);
  });

  it("both databases store them", async () => {
    const store = new SqliteStore(":memory:");
    try {
      await store.insertPlannerItem(USER, { title: "Start reading: Dune", category: "readings", date: TODAY, startTime: null, endTime: null, location: null, notes: null });
      await store.insertPlannerItem(USER, { title: "Hike", category: "outdoor", date: TODAY, startTime: null, endTime: null, location: null, notes: null });
      expect((await store.listPlannerItems(USER, { category: "readings" })).map((i) => i.title)).toEqual(["Start reading: Dune"]);
      expect((await store.listPlannerItems(USER, { category: "outdoor" })).map((i) => i.bookingStatus)).toEqual([null]);
    } finally {
      store.close();
    }
  });
});

// ---------------------------------------------------------------------------

const place = (over: Partial<NewSavedPlace> = {}): NewSavedPlace => ({
  name: "Cal Pep", region: "Europe", country: "Spain", city: "Barcelona", category: "restaurant", rating: 5, notes: null,
  mapsUrl: null, googlePlaceId: null, bookingPlatform: null, bookingUrl: null, phone: null, email: null, priceRange: null, ...over,
});

describe("❤️ Favourite Places vs ✨ Wishlist", () => {
  let store: SqliteStore;
  beforeEach(() => {
    store = new SqliteStore(":memory:");
  });
  afterEach(() => store.close());

  it("new places are favourites unless you say Wishlist; the filter and the one-click move work", async () => {
    const fav = await store.insertPlace(USER, place());
    const wish = await store.insertPlace(USER, place({ name: "Alhambra", city: "Granada", category: "sight", rating: 3, status: "wishlist" }));
    expect([fav.status, wish.status]).toEqual(["favorite", "wishlist"]);
    expect((await store.listPlaces(USER, { status: "wishlist" })).map((p) => p.name)).toEqual(["Alhambra"]);
    expect((await store.listPlaces(USER, { status: "favorite" })).map((p) => p.name)).toEqual(["Cal Pep"]);

    // Been there: move it to favourites with a rating.
    expect(await store.setPlaceStatus(USER, wish.id, "favorite", 5)).toMatchObject({ status: "favorite", rating: 5 });
    // Editing a place keeps its list; another person can't move yours.
    await store.setPlaceStatus(USER, fav.id, "wishlist");
    expect((await store.updatePlace(USER, fav.id, place({ notes: "Go early" })))?.status).toBe("wishlist");
    expect(await store.setPlaceStatus("someone@example.com", fav.id, "favorite")).toBeNull();
    expect((await store.getPlace(USER, fav.id))?.status).toBe("wishlist");
  });

  it("validation keeps the list you picked", () => {
    expect(validateNewPlace({ ...place(), status: "wishlist" })).toMatchObject({ ok: true, value: { status: "wishlist" } });
    const plain = validateNewPlace({ ...place() });
    expect(plain.ok && "status" in plain.value).toBe(false); // left out = favourite (or keep, when editing)
  });

  it("an older database gains the column, and every existing place becomes a favourite", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hub-status-"));
    const file = path.join(dir, "old.db");
    const old = new Database(file);
    old.exec(`CREATE TABLE saved_places (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, name TEXT NOT NULL, city TEXT NOT NULL,
      category TEXT NOT NULL, rating INTEGER NOT NULL, notes TEXT, maps_url TEXT, google_place_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    old.prepare("INSERT INTO saved_places (user_id, name, city, category, rating) VALUES (?, ?, ?, ?, ?)").run(USER, "Cal Pep", "Barcelona", "restaurant", 5);
    old.close();
    const upgraded = new SqliteStore(file);
    try {
      expect((await upgraded.listPlaces(USER)).map((p) => [p.name, p.status, p.country])).toEqual([["Cal Pep", "favorite", "Spain"]]);
    } finally {
      upgraded.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("Supabase: maps the column, and still saves when the live database hasn't got it yet", async () => {
    const base = { id: 1, user_id: "u", name: "X", city: "Y", category: "sight", rating: 3, created_at: "" };
    expect(toPlace({ ...base, status: "wishlist" }).status).toBe("wishlist");
    expect(toPlace(base).status).toBe("favorite");
    expect(isMissingStatusColumn({ code: "PGRST204", message: "Could not find the 'status' column of 'places' in the schema cache" })).toBe(true);
    expect(isMissingStatusColumn({ code: "23514", message: "violates check constraint" })).toBe(false);

    vi.spyOn(console, "warn").mockImplementation(() => {});
    const sent: Record<string, unknown>[] = [];
    const missing = { code: "PGRST204", message: "Could not find the 'status' column of 'places' in the schema cache" };
    const rows = [{ ...base, name: "Old place" }];
    const fakeDb = {
      from: () => {
        const filters: string[] = [];
        const builder = {
          insert: (row: Record<string, unknown>) => {
            sent.push(row);
            return { select: () => ({ single: async () => ("status" in row ? { data: null, error: missing } : { data: { id: 9, created_at: "", ...row }, error: null }) }) };
          },
          select: () => builder,
          eq: (column: string) => {
            filters.push(column);
            return builder;
          },
          order: async () => (filters.includes("status") ? { data: null, error: missing } : { data: rows, error: null }),
        };
        return builder;
      },
    } as unknown as SupabaseClient;
    const supa = new SupabaseStore(fakeDb);
    const saved = await supa.insertPlace("u", place({ status: "wishlist" }));
    expect(sent.map((r) => r.status)).toEqual(["wishlist", undefined]);
    expect(saved.status).toBe("favorite"); // the action then explains how to turn on the Wishlist
    expect((await supa.listPlaces("u", { status: "favorite" })).map((p) => p.name)).toEqual(["Old place"]);
    expect(await supa.listPlaces("u", { status: "wishlist" })).toEqual([]);
    vi.restoreAllMocks();
  });

  it("the /places address keeps the view and filters", () => {
    expect(placesHref({ view: "wishlist", country: "Spain", cat: undefined })).toBe("/places?view=wishlist&country=Spain");
    expect(placesHref({})).toBe("/places");
  });
});

// ---------------------------------------------------------------------------

describe("the places map", () => {
  it("knows where every country and every seeded city is", () => {
    for (const country of KNOWN_COUNTRIES) expect(countryCoords(country), country).not.toBeNull();
    for (const p of GLOBAL_PLACES) expect(cityCoords(p.city), p.city).not.toBeNull();
    expect(countryCoords("USA")).toEqual(countryCoords("United States"));
    expect(cityCoords("Kraków")).toEqual(cityCoords("krakow"));
    // An unknown city falls back to its country; an unknown country isn't drawn.
    expect(placeCoords({ city: "Tiny village", country: "Spain" })).toEqual(countryCoords("Spain"));
    expect(placeCoords({ city: "Nowhere", country: "Atlantis" })).toBeNull();
  });

  it("groups places into one marker per city and one bubble per country", () => {
    const map = buildMapData([
      { id: 1, name: "Cal Pep", city: "Barcelona", country: "Spain", status: "favorite", icon: "🍽️" },
      { id: 2, name: "Sagrada Família", city: "barcelona", country: "Spain", status: "wishlist", icon: "🏛️" },
      { id: 3, name: "Prado", city: "Madrid", country: "Spain", status: "wishlist", icon: "🖼️" },
      { id: 4, name: "Somewhere", city: "Nowhere", country: "Atlantis", status: "favorite", icon: "📍" },
    ]);
    expect(map.countries).toEqual([{ country: "Spain", at: countryCoords("Spain"), count: 3 }]);
    expect(map.cities.map((c) => [c.city, c.places.length])).toEqual([["Barcelona", 2], ["Madrid", 1]]);
  });
});

// ---------------------------------------------------------------------------

describe("Ideas → ✨ Wishlist and 📅 Planner", () => {
  it("reads where an idea is", () => {
    expect(ideaLocation("Lisbon, Portugal")).toEqual({ name: "Lisbon", city: "Lisbon", country: "Portugal" });
    expect(ideaLocation("Caminito del Rey — Málaga, Spain")).toEqual({ name: "Caminito del Rey", city: "Málaga", country: "Spain" });
    expect(ideaLocation("Arthur's Seat — Edinburgh, Scotland")).toEqual({ name: "Arthur's Seat", city: "Edinburgh", country: "United Kingdom" });
    expect(ideaLocation("Kyoto")).toEqual({ name: "Kyoto", city: "Kyoto", country: "Japan" });
    expect(ideaLocation("Sunrise hike")).toBeNull();
  });

  it("every starter place idea can be saved to the Wishlist in one click", () => {
    for (const rec of DEFAULT_RECOMMENDATIONS.filter((r) => r.kind === "place" && ideaLocation(r.title))) {
      const result = ideaToWishlistPlace(rec);
      expect(result.ok, rec.title).toBe(true);
      expect(result.ok && result.value.status).toBe("wishlist");
    }
    const hike = ideaToWishlistPlace(idea({ title: "Caminito del Rey — Málaga, Spain", tag: "Hike" }));
    expect(hike).toMatchObject({ ok: true, value: { name: "Caminito del Rey", city: "Málaga", country: "Spain", region: "Europe", category: "park" } });
    // No city in the idea: you type it.
    expect(ideaToWishlistPlace(idea({ title: "Sunrise hike", tag: "Outdoors" })).ok).toBe(false);
    expect(ideaToWishlistPlace(idea({ title: "Sunrise hike", tag: "Outdoors" }), { city: "Montseny", country: "Spain" })).toMatchObject({ ok: true, value: { city: "Montseny" } });
  });

  it("files ideas under the right kind of place (whole words only)", () => {
    const edinburgh = idea({ title: "Edinburgh, Scotland", description: "Old Town wynds, Arthur's Seat and cosy bookshops.", tag: "Trip" });
    expect(ideaToWishlistPlace(edinburgh)).toMatchObject({ ok: true, value: { category: "sight" } }); // not "Shop" because of "bookshops"
    expect(ideaToWishlistPlace(idea({ title: "Porto, Portugal", description: "Riverside walks and a port cellar tour." }))).toMatchObject({ value: { category: "sight" } });
    expect(ideaToWishlistPlace(idea({ title: "Prado Museum — Madrid, Spain", tag: "Museum", description: "Paintings." }))).toMatchObject({ value: { category: "museum" } });
    expect(ideaToWishlistPlace(idea({ title: "Mercado de San Miguel — Madrid, Spain", tag: "Food", description: "A covered food market." }))).toMatchObject({ value: { category: "shop" } });
  });

  it("starter ideas include outdoor and cultural places", () => {
    const places = DEFAULT_RECOMMENDATIONS.filter((r) => r.kind === "place");
    expect(places.filter((r) => defaultIdeaCategory(r) === "outdoor").length).toBeGreaterThanOrEqual(5);
    expect(places.some((r) => /Cultural|Museum/.test(r.tag ?? ""))).toBe(true);
  });

  it("picks a sensible Planner category", () => {
    expect(defaultIdeaCategory(idea({ tag: "City break" }))).toBe("trip");
    expect(defaultIdeaCategory(idea({ title: "Sunrise hike", tag: "Outdoors" }))).toBe("outdoor");
    expect(defaultIdeaCategory(idea({ title: "Route of the Cares — Picos de Europa, Spain", tag: "Trail" }))).toBe("outdoor");
    expect(defaultIdeaCategory(idea({ title: "Prado Museum — Madrid, Spain", tag: "Museum", description: "Paintings." }))).toBe("place");
    expect(defaultIdeaCategory(idea({ kind: "book", title: "Dune — Frank Herbert" }))).toBe("readings");
    expect(plannerChoicesFor(idea({ tag: "Hike" }))[0]).toBe("outdoor");
    expect(plannerChoicesFor(idea({ tag: "Hike" }))).toEqual(expect.arrayContaining(["trip", "outdoor", "place", "concert"]));
  });

  it("a trip fills every day from start to end", () => {
    const result = ideaToPlannerItems(idea({}), { start: "2026-12-18", end: "2026-12-21", category: "trip", today: TODAY });
    if (!result.ok) throw new Error(result.error);
    expect(result.items.map((i) => i.date)).toEqual(["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21"]);
    expect(result.items[0]).toMatchObject({ title: "Trip: Lisbon, Portugal", category: "trip", location: "Lisbon, Portugal" });
    expect(result.items[1].notes).toMatch(/^Day 2 of 4\./);
    const hike = ideaToPlannerItems(idea({ title: "Caminito del Rey — Málaga, Spain", tag: "Hike" }), { start: "2026-12-05", today: TODAY });
    expect(hike.ok && hike.items).toMatchObject([{ title: "Outdoors: Caminito del Rey", category: "outdoor", date: "2026-12-05" }]);
  });

  it("a book becomes Start reading (and Finish reading) under 📚 Readings", () => {
    expect(bookTitleAuthor("Atomic Habits — James Clear")).toEqual({ title: "Atomic Habits", author: "James Clear" });
    const book = idea({ kind: "book", title: "Atomic Habits — James Clear", tag: "Self-growth" });
    const result = ideaToPlannerItems(book, { start: "2027-06-21", end: "2027-07-31", today: TODAY });
    expect(result.ok && result.items.map((i) => [i.title, i.category, i.date])).toEqual([
      ["Start reading: Atomic Habits — James Clear", "readings", "2027-06-21"],
      ["Finish reading: Atomic Habits — James Clear", "readings", "2027-07-31"],
    ]);
    expect(ideaToPlannerItems(book, { start: "2027-06-21", today: TODAY }).ok && ideaToPlannerItems(book, { start: "2027-06-21", today: TODAY })).toMatchObject({ items: [{ date: "2027-06-21" }] });
  });

  it("adding the same plan twice never duplicates it", () => {
    const trip = ideaToPlannerItems(idea({ title: "Edinburgh, Scotland", tag: "Trip" }), { start: "2027-01-22", end: "2027-01-24", category: "trip", today: TODAY });
    if (!trip.ok) throw new Error(trip.error);
    // Already there: the 22nd as a single-day trip (any capitalisation).
    const existing = [{ title: "trip: EDINBURGH, United Kingdom", category: "trip" as const, date: "2027-01-22" }];
    const { fresh, skipped } = withoutDuplicates(trip.items, existing);
    expect(fresh.map((i) => i.date)).toEqual(["2027-01-23", "2027-01-24"]);
    expect(skipped).toBe(1);
    expect(withoutDuplicates(trip.items, trip.items).fresh).toEqual([]);
    // Same day but another category or title is a different event.
    expect(withoutDuplicates(trip.items, [{ ...existing[0], category: "outdoor" }]).skipped).toBe(0);
  });

  it("refuses dates in the past, backwards ranges and very long plans", () => {
    const i = idea({});
    expect(ideaToPlannerItems(i, { start: "", today: TODAY })).toMatchObject({ ok: false });
    expect(ideaToPlannerItems(i, { start: "2026-11-01", today: TODAY })).toMatchObject({ ok: false, error: /future/ });
    expect(ideaToPlannerItems(i, { start: "2026-12-10", end: "2026-12-01", today: TODAY })).toMatchObject({ ok: false, error: /on or after/ });
    expect(ideaToPlannerItems(i, { start: "2026-12-01", end: "2027-02-01", today: TODAY })).toMatchObject({ ok: false, error: /31 days/ });
  });

  it("offers handy dates (this weekend, next month, summer)", () => {
    expect(datePresets(TODAY)).toEqual([
      { label: "This weekend", date: "2026-12-05" },
      { label: "Next month", date: "2026-12-01" },
      { label: "☀️ Summer", date: "2027-06-21" },
    ]);
  });

  it("people with the older ideas get the new outdoor & cultural ones too", async () => {
    const store = new SqliteStore(":memory:");
    try {
      await store.insertRecommendations(USER, [{ kind: "place", title: "Lisbon, Portugal", description: "Old idea", tag: "City break", shown: true }]);
      await ensureUserSetup(store, USER);
      const titles = (await store.listRecommendations(USER, "place")).map((r) => r.title);
      expect(titles).toContain("Caminito del Rey — Málaga, Spain");
      expect(titles.filter((t) => t === "Lisbon, Portugal")).toHaveLength(1);
      const count = titles.length;
      await ensureUserSetup(store, USER); // runs on every page: never adds twice
      expect((await store.listRecommendations(USER, "place")).length).toBe(count);
    } finally {
      store.close();
    }
  });
});

// ---------------------------------------------------------------------------

describe("Today: Coming up", () => {
  it("shows every category in the next 14 days, merging multi-day plans", async () => {
    const store = new SqliteStore(":memory:");
    try {
      const add = (title: string, category: Parameters<typeof store.insertPlannerItem>[1]["category"], date: string) =>
        store.insertPlannerItem(USER, { title, category, date, startTime: null, endTime: null, location: null, notes: null });
      await add("Dentist", "medical", "2026-12-01");
      await add("Start reading: Dune", "readings", "2026-12-02");
      for (const d of ["2026-12-04", "2026-12-05", "2026-12-06"]) await add("Trip: Lisbon, Portugal", "trip", d);
      await add("Hike", "outdoor", "2026-12-12");
      await add("Too far", "concert", "2026-12-20");
      const done = await add("Done already", "friends", "2026-12-03");
      await store.setPlannerItemDone(USER, done.id, true);

      const items = await getComingUp(store, USER, TODAY, 14);
      expect(items.map((i) => [i.title, i.date, i.untilDate])).toEqual([
        ["Dentist", "2026-12-01", null],
        ["Start reading: Dune", "2026-12-02", null],
        ["Trip: Lisbon, Portugal", "2026-12-04", "2026-12-06"],
        ["Hike", "2026-12-12", null],
      ]);
    } finally {
      store.close();
    }
  });
});
