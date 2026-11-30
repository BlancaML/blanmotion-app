// Trips: validation, countdown, packing suggestions, and storage (SQLite).

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SqliteStore } from "@/lib/data/sqlite";
import { toTrip, isMissingTable } from "@/lib/data/supabase";
import { guessTripKinds, newPackingItems, packingSuggestions, weatherFor } from "@/lib/packing";
import { findSameTrip, splitTrips, timingLabel, tripDays, tripDaysInPlanner, tripPlannerItems, tripTiming, validateTrip } from "@/lib/trips";

const USER = "test@example.com";
const TODAY = "2026-11-30";

describe("trip rules", () => {
  it("validates and tidies a new trip", () => {
    expect(validateTrip({ city: "edinburgh", startDate: "2027-01-22", endDate: "2027-01-24" })).toEqual({
      ok: true,
      value: { name: "edinburgh trip", city: "Edinburgh", country: "United Kingdom", region: "Europe", startDate: "2027-01-22", endDate: "2027-01-24", notes: null },
    });
    expect(validateTrip({ city: "Lisbon", country: "portugal", startDate: "2027-03-01" })).toMatchObject({ ok: true, value: { country: "Portugal", endDate: "2027-03-01" } });
    expect(validateTrip({ city: "", startDate: "2027-01-01" })).toMatchObject({ ok: false });
    expect(validateTrip({ city: "Rome", startDate: "2027-02-10", endDate: "2027-02-01" })).toMatchObject({ ok: false, error: /on or after/ });
    expect(validateTrip({ city: "Rome", startDate: "2027-01-01", endDate: "2027-04-01" })).toMatchObject({ ok: false, error: /60 days/ });
  });

  it("counts down, knows when you're on the trip, and when it's over", () => {
    const trip = { startDate: "2026-12-04", endDate: "2026-12-06" };
    expect(tripDays(trip)).toBe(3);
    expect(timingLabel(tripTiming(trip, TODAY))).toBe("In 4 days");
    expect(timingLabel(tripTiming(trip, "2026-12-05"))).toBe("On the trip · day 2 of 3");
    expect(timingLabel(tripTiming(trip, "2026-12-07"))).toBe("Done");
    expect(timingLabel(tripTiming({ startDate: "2027-01-22", endDate: "2027-01-24" }, TODAY))).toBe("In 8 weeks");
  });

  it("treats the same city with overlapping dates as the same trip", () => {
    const trips = [toTrip({ id: 1, user_id: "u", name: "Edinburgh trip", city: "Edinburgh", start_date: "2027-01-22", end_date: "2027-01-24", created_at: "" })];
    expect(findSameTrip(trips, { city: "edinburgh", startDate: "2027-01-24", endDate: "2027-01-26" })?.id).toBe(1);
    expect(findSameTrip(trips, { city: "Edinburgh", startDate: "2027-03-01", endDate: "2027-03-02" })).toBeNull();
    const { upcoming, past } = splitTrips([...trips, { ...trips[0], id: 2, startDate: "2026-10-01", endDate: "2026-10-03" }], TODAY);
    expect([upcoming.map((t) => t.id), past.map((t) => t.id)]).toEqual([[1], [2]]);
  });

  it("recognises a live database that doesn't have the trips table yet", () => {
    expect(isMissingTable({ code: "PGRST205", message: "Could not find the table 'public.trips' in the schema cache" })).toBe(true);
    expect(isMissingTable({ code: "42P01", message: 'relation "public.trips" does not exist' })).toBe(true);
    expect(isMissingTable({ code: "23514", message: "violates check constraint" })).toBe(false);
  });
});

describe("trips in SQLite", () => {
  let store: SqliteStore;
  beforeEach(() => {
    store = new SqliteStore(":memory:");
  });
  afterEach(() => store.close());

  it("saves trips and their packing list, only for their owner", async () => {
    const result = validateTrip({ city: "Edinburgh", startDate: "2027-01-22", endDate: "2027-01-24" });
    if (!result.ok) throw new Error(result.error);
    const trip = await store.insertTrip(USER, result.value);
    await store.addTripItems(USER, trip.id, ["Umbrella", "Warm coat"]);
    const [umbrella] = await store.listTripItems(USER, trip.id);
    await store.setTripItemPacked(USER, umbrella.id, true);
    expect((await store.listTripItems(USER, trip.id)).map((i) => [i.text, i.packed])).toEqual([["Umbrella", true], ["Warm coat", false]]);

    // Someone else can't see, change or add to it.
    expect(await store.getTrip("other@example.com", trip.id)).toBeNull();
    await expect(store.addTripItems("other@example.com", trip.id, ["Sneaky"])).rejects.toThrow();
    await store.setTripItemPacked("other@example.com", umbrella.id, false);
    expect((await store.listTripItems(USER, trip.id))[0].packed).toBe(true);

    expect((await store.updateTrip(USER, trip.id, { ...result.value, name: "Edinburgh long weekend" }))?.name).toBe("Edinburgh long weekend");
    await store.deleteTrip(USER, trip.id);
    expect(await store.listTrips(USER)).toEqual([]);
    expect(await store.listTripItems(USER, trip.id)).toEqual([]);
  });
});

describe("packing suggestions", () => {
  const trip = (over: Record<string, string | null>) => ({ name: "Trip", notes: null, country: "Spain", startDate: "2027-01-22", endDate: "2027-01-24", ...over });

  it("knows the weather: seasons, southern hemisphere, tropics and rainy places", () => {
    expect(weatherFor("United Kingdom", 1)).toEqual({ temp: "cold", rainy: true });
    expect(weatherFor("Spain", 7)).toEqual({ temp: "hot", rainy: false });
    expect(weatherFor("Australia", 7).temp).toBe("cold"); // July is winter there
    expect(weatherFor("Australia", 1).temp).toBe("warm");
    expect(weatherFor("Thailand", 1)).toEqual({ temp: "hot", rainy: false });
    expect(weatherFor("Thailand", 8)).toEqual({ temp: "hot", rainy: true }); // rainy season
    expect(weatherFor("Iceland", 4).temp).toBe("cold");
  });

  it("guesses the kind of trip from its name", () => {
    expect(guessTripKinds({ name: "Mar / PhD", notes: null })).toEqual(["work"]);
    expect(guessTripKinds({ name: "Ski week", notes: "Andorra with friends" })).toEqual(["snow"]);
    expect(guessTripKinds({ name: "Edinburgh trip", notes: null })).toEqual(["city"]);
  });

  it("fits the place, season, length and kind of trip", () => {
    // Manchester, end of January, 4 days, PhD.
    const phd = packingSuggestions(trip({ name: "Mar / PhD", country: "United Kingdom", startDate: "2027-01-29", endDate: "2027-02-01" }));
    expect(phd).toEqual(expect.arrayContaining(["Passport", "Plug adapter", "Some local cash", "Warm coat", "Umbrella or rain jacket", "Laptop + charger", "Smart outfit", "Underwear & socks × 5"]));
    expect(phd).not.toContain("Swimsuit");

    // A week on a Spanish beach in July: no passport, adapter or coat; sun and swim things instead.
    const beach = packingSuggestions(trip({ country: "Spain", startDate: "2027-07-01", endDate: "2027-07-07" }), ["beach"]);
    expect(beach).toEqual(expect.arrayContaining(["ID card / passport", "Swimsuit", "Sun cream", "Sun hat"]));
    expect(beach).not.toEqual(expect.arrayContaining(["Plug adapter"]));
    expect(beach).not.toContain("Warm coat");

    // A 12-day trip packs for a week and washes.
    expect(packingSuggestions(trip({ startDate: "2027-03-01", endDate: "2027-03-12" }))).toEqual(expect.arrayContaining(["Underwear & socks × 8", "Laundry bag"]));
  });

  it("only adds what isn't on the list yet (ignoring quantities and capitals)", () => {
    expect(newPackingItems(["warm coat", "Underwear & socks × 3"], ["Warm coat", "Underwear & socks × 5", "Gloves", "Gloves"])).toEqual(["Gloves"]);
  });
});

describe("a trip in the Planner", () => {
  const t = { name: "Mar / PhD", city: "Manchester", country: "United Kingdom", startDate: "2027-01-29", endDate: "2027-02-01", notes: "Viva on Friday" };

  it("adds one ✈️ Trips event per day, and recognises them again later", () => {
    const items = tripPlannerItems(t);
    expect(items.map((i) => i.date)).toEqual(["2027-01-29", "2027-01-30", "2027-01-31", "2027-02-01"]);
    expect(items[0]).toMatchObject({ title: "Trip: Manchester, United Kingdom", category: "trip", notes: "Day 1 of 4. Mar / PhD · Viva on Friday" });
    // Its own days are found; other plans on those days (or another trip) are left alone.
    const planner = [...items, { title: "Dinner at Mughli", category: "dinner" as const, date: "2027-01-30" }, { title: "Trip: Manchester, United Kingdom", category: "trip" as const, date: "2027-03-01" }];
    expect(tripDaysInPlanner(t, planner)).toHaveLength(4);
  });
});
