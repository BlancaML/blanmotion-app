// Phase 2 checks that run offline:
//  • supabase/schema.sql runs in a real Postgres (PGlite, in memory) and its Row Level Security
//    really keeps each person's rows private;
//  • the Supabase store's row conversions, the Google sign-in allow-list rule, and Google Places parsing.

import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { afterGoogleSignIn } from "@/lib/auth/access";
import { escapeLike, toPlace, toPlannerItem, toRecommendation, toSettings } from "@/lib/data/supabase";
import { searchPlaces } from "@/lib/integrations/places";
import { GooglePlacesProvider, locationFromGoogle } from "@/lib/integrations/places/google";

const ALICE = "11111111-1111-1111-1111-111111111111";
const BOB = "22222222-2222-2222-2222-222222222222";

// What Supabase provides that plain Postgres doesn't: the auth schema, auth.uid() and the API roles.
const SUPABASE_STUB = `
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema auth to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
`;

describe("supabase/schema.sql (real Postgres via PGlite)", () => {
  let db: PGlite;

  /** Run SQL as a signed-in person (like Supabase does for API requests). */
  const as = async <T,>(userId: string | null, sql: string, params: unknown[] = []) => {
    await db.exec(userId ? `set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);` : "set role anon;");
    try {
      return (await db.query<T>(sql, params)).rows;
    } finally {
      await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
    }
  };

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(SUPABASE_STUB);
    await db.exec(fs.readFileSync(path.join(process.cwd(), "supabase/schema.sql"), "utf8"));
    // Running it twice must be safe.
    await db.exec(fs.readFileSync(path.join(process.cwd(), "supabase/schema.sql"), "utf8"));
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'alice@example.com', '{\"full_name\":\"Alice A\"}'), ($2, 'bob@example.com', '{}')", [ALICE, BOB]);
  }, 30_000);
  afterAll(() => db?.close());

  it("creates a profile for every new sign-in", async () => {
    const rows = (await db.query<{ email: string; name: string | null }>("select email, name from public.profiles order by email")).rows;
    expect(rows).toEqual([
      { email: "alice@example.com", name: "Alice A" },
      { email: "bob@example.com", name: null },
    ]);
  });

  it("switches on Row Level Security for every table", async () => {
    const rows = (await db.query<{ relname: string; relrowsecurity: boolean }>(
      "select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname",
    )).rows;
    expect(rows.map((r) => r.relname)).toEqual([
      "connected_calendars", "fridge_items", "google_tokens", "habit_logs", "habits", "places", "planner_items",
      "points_ledger", "profiles", "quotes", "recommendations", "trip_items", "trips", "user_settings",
    ]);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
  });

  it("each person only sees and changes their own rows", async () => {
    await as(ALICE, "insert into public.planner_items (title, category, date) values ('Alice dentist', 'medical', '2026-12-01')");
    await as(BOB, "insert into public.planner_items (title, category, date) values ('Bob gym', 'personal', '2026-12-01')");
    await as(ALICE, "insert into public.places (name, city, country, region, category, rating) values ('Koy Shunka', 'Barcelona', 'Spain', 'Europe', 'restaurant', 5)");

    expect(await as<{ title: string }>(ALICE, "select title from public.planner_items")).toEqual([{ title: "Alice dentist" }]);
    expect(await as<{ title: string }>(BOB, "select title from public.planner_items")).toEqual([{ title: "Bob gym" }]);
    expect(await as(BOB, "select * from public.places")).toEqual([]);

    // Bob can't change or delete Alice's rows (they're invisible to him)…
    expect(await as(BOB, "update public.planner_items set title = 'hacked' where title = 'Alice dentist' returning id")).toEqual([]);
    expect(await as(BOB, "delete from public.planner_items where title = 'Alice dentist' returning id")).toEqual([]);
    // …and can't create rows in her name.
    await expect(as(BOB, `insert into public.planner_items (user_id, title, category, date) values ('${ALICE}', 'sneaky', 'personal', '2026-12-01')`)).rejects.toThrow(/row-level security/);
    // Signed-out visitors get nothing at all.
    await expect(as(null, "select * from public.planner_items")).rejects.toThrow(/permission denied/);
  });

  it("protects Google tokens, settings and fridges the same way", async () => {
    await as(ALICE, "insert into public.google_tokens (access_token, refresh_token) values ('a-token', 'a-refresh')");
    await as(ALICE, "insert into public.user_settings (llm_provider) values ('gemini')");
    await as(ALICE, "insert into public.fridge_items (name) values ('Eggs')");
    expect(await as(BOB, "select * from public.google_tokens")).toEqual([]);
    expect(await as(BOB, "select * from public.user_settings")).toEqual([]);
    expect(await as<{ name: string }>(ALICE, "select name from public.fridge_items")).toEqual([{ name: "Eggs" }]);
    // The fridge ignores capitals: "eggs" is a duplicate.
    await expect(as(ALICE, "insert into public.fridge_items (name) values ('eggs')")).rejects.toThrow(/duplicate key/);
  });

  it("a habit check-off can only point at your own habit", async () => {
    const [alicesHabit] = await as<{ id: number }>(ALICE, "insert into public.habits (name) values ('Read') returning id");
    await as(ALICE, `insert into public.habit_logs (habit_id, date) values (${alicesHabit.id}, '2026-11-29')`);
    await expect(as(BOB, `insert into public.habit_logs (habit_id, date) values (${alicesHabit.id}, '2026-11-30')`)).rejects.toThrow(/does not belong/);
  });

  it("trips: only yours are visible, packing items can only go on your own trip, and they go when the trip goes", async () => {
    const [trip] = await as<{ id: number }>(ALICE, "insert into public.trips (name, city, country, start_date, end_date) values ('Edinburgh trip', 'Edinburgh', 'United Kingdom', '2027-01-22', '2027-01-24') returning id");
    await as(ALICE, `insert into public.trip_items (trip_id, text) values (${trip.id}, 'Umbrella')`);
    expect(await as(BOB, "select * from public.trips")).toEqual([]);
    expect(await as(BOB, "select * from public.trip_items")).toEqual([]);
    await expect(as(BOB, `insert into public.trip_items (trip_id, text) values (${trip.id}, 'Sneaky')`)).rejects.toThrow(/does not belong/);
    await expect(as(ALICE, "insert into public.trips (name, city, start_date, end_date) values ('Backwards', 'Rome', '2027-02-10', '2027-02-01')")).rejects.toThrow(/check/);
    await as(ALICE, `delete from public.trips where id = ${trip.id}`);
    expect(await as(ALICE, "select * from public.trip_items")).toEqual([]);
  });

  it("stores a synced event only once per person, and quotes are readable by everyone signed in", async () => {
    await as(ALICE, "insert into public.planner_items (title, category, date, external_uid, external_calendar_id) values ('Sync', 'personal', '2026-12-02', 'uid-1|2026-12-02', 1)");
    await expect(
      as(ALICE, "insert into public.planner_items (title, category, date, external_uid, external_calendar_id) values ('Sync', 'personal', '2026-12-02', 'uid-1|2026-12-02', 2)"),
    ).rejects.toThrow(/duplicate key/);
    // Bob may have the same uid in his own planner.
    await as(BOB, "insert into public.planner_items (title, category, date, external_uid, external_calendar_id) values ('Sync', 'personal', '2026-12-02', 'uid-1|2026-12-02', 3)");
    expect((await as<{ n: number }>(BOB, "select count(*)::int as n from public.quotes"))[0].n).toBe(12);
  });

  it("checks price ranges, ratings and time formats", async () => {
    await expect(as(ALICE, "insert into public.places (name, city, category, rating) values ('X', 'Rome', 'restaurant', 6)")).rejects.toThrow(/check/);
    await expect(as(ALICE, "insert into public.places (name, city, category, rating, price_range) values ('X', 'Rome', 'restaurant', 4, '$$$$$')")).rejects.toThrow(/check/);
    await expect(as(ALICE, "insert into public.places (name, city, category, rating) values ('X', 'Rome', 'volcano', 4)")).rejects.toThrow(/check/);
    await as(ALICE, "insert into public.places (name, city, country, region, category, rating) values ('Tetnuldi', 'Mestia', 'Georgia', 'Europe', 'ski_resort', 5)");
    await expect(as(ALICE, "insert into public.planner_items (title, category, date, booking_status) values ('X', 'dinner', '2026-12-01', 'maybe')")).rejects.toThrow(/check/);
    await as(ALICE, "insert into public.planner_items (title, category, date, booking_status) values ('Dinner at X', 'dinner', '2026-12-01', 'pending')");
    await as(ALICE, "update public.places set booking_status = 'booked' where name = 'Tetnuldi'");
    // ❤️ Favourite Places vs ✨ Wishlist: existing places default to 'favorite', only the two lists are allowed.
    expect((await as<{ status: string }>(ALICE, "select status from public.places where name = 'Tetnuldi'"))[0].status).toBe("favorite");
    await as(ALICE, "update public.places set status = 'wishlist' where name = 'Tetnuldi'");
    await expect(as(ALICE, "update public.places set status = 'maybe' where name = 'Tetnuldi'")).rejects.toThrow(/check/);
    await expect(as(ALICE, "insert into public.planner_items (title, category, date, start_time) values ('X', 'personal', '2026-12-01', '9am')")).rejects.toThrow(/check/);
  });
});

describe("Supabase store: turning rows into app objects", () => {
  it("converts planner items, including synced ones", () => {
    const base = { id: "5", user_id: ALICE, title: "Gym", category: "personal", date: "2026-12-01", start_time: "08:00", end_time: null, location: null, notes: null, done: true, created_at: "2026-11-29T10:00:00Z" };
    expect(toPlannerItem({ ...base, external_uid: null, external_calendar_id: null })).toMatchObject({ id: 5, done: true, external: null });
    expect(toPlannerItem({ ...base, external_uid: "u|2026-12-01", external_calendar_id: 3, external_label: "Work", external_color: "#123456" }).external).toEqual({
      calendarId: 3,
      uid: "u|2026-12-01",
      label: "Work",
      color: "#123456",
    });
  });

  it("converts places, settings and AI recipes stored as JSON", () => {
    expect(toPlace({ id: 1, user_id: ALICE, name: "X", region: "Europe", country: "Spain", city: "Barcelona", category: "restaurant", rating: 4, price_range: "$$", created_at: "" })).toMatchObject({
      region: "Europe",
      country: "Spain",
      priceRange: "$$",
      bookingPlatform: null,
    });
    expect(toSettings({ user_id: ALICE, llm_provider: "gemini", alert_in_app: true, alert_browser: false, alert_email_digest: false, alert_days_ahead: 7, calendar_token: null })).toMatchObject({
      llmProvider: "gemini",
      alertDaysAhead: 7,
    });
    const recipe = { title: "Eggs", prepMinutes: 5, cookMinutes: 5, ingredients: [{ name: "eggs", quantity: "2" }, { name: "salt", quantity: "a pinch" }], steps: ["Cook."] };
    expect(toRecommendation({ id: 2, user_id: ALICE, kind: "meal", title: "Eggs", description: "", favorite: false, shown: true, recipe_json: recipe }).recipe).toMatchObject({ title: "Eggs", source: "ai" });
  });

  it("escapes wildcards so filters match exactly", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
    expect(escapeLike("Barcelona")).toBe("Barcelona");
  });
});

describe("Google sign-in allow-list", () => {
  const allowed = ["you@example.com"];

  it("lets allowed emails in and sends them where they were going", () => {
    expect(afterGoogleSignIn("You@Example.com", allowed, "/planner")).toEqual({ type: "signed-in", to: "/planner" });
    expect(afterGoogleSignIn("you@example.com", allowed, "https://evil.example")).toEqual({ type: "signed-in", to: "/" });
  });

  it("signs out anyone else with an “Access restricted” message", () => {
    expect(afterGoogleSignIn("stranger@example.com", allowed, "/")).toEqual({ type: "restricted", to: "/login?error=restricted" });
    expect(afterGoogleSignIn(null, allowed, "/")).toMatchObject({ type: "restricted" });
    expect(afterGoogleSignIn("you@example.com", [], "/")).toMatchObject({ type: "restricted" }); // empty list = nobody
  });
});

describe("Google Places (New): region, country and city", () => {
  it("reads Google's structured address parts", () => {
    expect(
      locationFromGoogle({
        formattedAddress: "Carrer de Sant Pere Més Alt, 5, 08003 Barcelona, Spain",
        addressComponents: [
          { longText: "Barcelona", types: ["locality", "political"] },
          { longText: "Catalonia", types: ["administrative_area_level_1"] },
          { longText: "Spain", shortText: "ES", types: ["country", "political"] },
        ],
      }),
    ).toEqual({ city: "Barcelona", country: "Spain", region: "Europe" });
    // UK addresses use "postal_town"; Google's "United States" works too.
    expect(locationFromGoogle({ addressComponents: [{ longText: "London", types: ["postal_town"] }, { longText: "United Kingdom", types: ["country"] }] })).toMatchObject({
      city: "London",
      region: "Europe",
    });
    // No parts? Fall back to reading the address text.
    expect(locationFromGoogle({ formattedAddress: "1 Main St, New York, NY 10001, USA" })).toEqual({ city: "New York", country: "United States", region: "North America" });
  });

  it("asks Google for the address parts and falls back to curated picks if Google fails", async () => {
    let mask = "";
    const ok = (async (_u: string, init: RequestInit) => {
      mask = (init.headers as Record<string, string>)["X-Goog-FieldMask"];
      return Response.json({
        places: [{ id: "p1", displayName: { text: "Sushi Shin" }, addressComponents: [{ longText: "Tokyo", types: ["locality"] }, { longText: "Japan", types: ["country"] }], primaryType: "sushi_restaurant" }],
      });
    }) as unknown as typeof fetch;
    const found = await searchPlaces(new GooglePlacesProvider({ apiKey: "k", fetch: ok }), "sushi");
    expect(mask).toContain("places.addressComponents");
    expect(found.results[0]).toMatchObject({ name: "Sushi Shin", city: "Tokyo", country: "Japan", region: "Asia" });

    const broken = (async () => new Response("{}", { status: 403 })) as unknown as typeof fetch;
    const fallback = await searchPlaces(new GooglePlacesProvider({ apiKey: "bad", fetch: broken }), "sushi", { city: "Barcelona" });
    expect(fallback.notice).toBe("Google Places rejected the API key. Showing curated picks instead.");
    expect(fallback.results.map((r) => r.name)).toContain("Monster Sushi");
  });
});
