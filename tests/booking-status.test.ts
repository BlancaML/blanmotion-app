// Booking status for Dinner Reservations: ⏳ pending ⇄ ✅ booked.

import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  bookingStatusFromRow,
  defaultBookingStatus,
  mapsUrlFromNotes,
  notesForBookingStatus,
  restaurantFromItem,
} from "@/lib/booking-status";
import { SqliteStore } from "@/lib/data/sqlite";
import { SupabaseStore, isMissingBookingColumn, toPlace, toPlannerItem } from "@/lib/data/supabase";
import { reservationToPlannerItem } from "@/lib/services/concierge";
import { setDinnerBookingStatus } from "@/lib/services/planner";

const USER = "test@example.com";
const PLANNED_NOTE = "📝 Planned for 2 people: not booked yet. Book a table, then update this note. Map: https://www.google.com/maps/search/?api=1&query=Cal%20Pep";

const dinner = { title: "Dinner at Cal Pep", category: "dinner" as const, date: "2026-12-04", startTime: "21:00", endTime: "23:00", location: "Cal Pep, Barcelona", notes: PLANNED_NOTE };

describe("booking status rules", () => {
  it("dinners start pending; other events have no status", () => {
    expect(defaultBookingStatus("dinner")).toBe("pending");
    expect(defaultBookingStatus("dinner", "booked")).toBe("booked");
    expect(defaultBookingStatus("dinner", "nonsense")).toBe("pending");
    expect(defaultBookingStatus("concert", "booked")).toBeNull();
  });

  it("rewrites the note to match, and back again", () => {
    const booked = notesForBookingStatus(PLANNED_NOTE, "booked")!;
    expect(booked).toBe("✅ Booked for 2 people. Map: https://www.google.com/maps/search/?api=1&query=Cal%20Pep");
    expect(booked).not.toMatch(/not booked yet/);
    const pending = notesForBookingStatus(booked, "pending")!;
    expect(pending).toBe("📝 Planned for 2 people: not booked yet. Map: https://www.google.com/maps/search/?api=1&query=Cal%20Pep");
    // Already matching → unchanged.
    expect(notesForBookingStatus(booked, "booked")).toBe(booked);
    expect(notesForBookingStatus(PLANNED_NOTE, "pending")).toBe(PLANNED_NOTE);
    // Requests by email turn into "Booked" too.
    expect(notesForBookingStatus("⏳ Requested by email / phone for 4 people: waiting for the restaurant to confirm.", "booked")).toBe("✅ Booked for 4 people.");
    // Free text: "not booked yet" → "Booked", or a short prefix.
    expect(notesForBookingStatus("Table by the window, not booked yet", "booked")).toBe("Table by the window, Booked");
    expect(notesForBookingStatus(null, "booked")).toBe("✅ Booked.");
    expect(notesForBookingStatus(null, "pending")).toBe("📝 Not booked yet.");
  });

  it("reads the status back from the note when the column is empty or missing", () => {
    expect(bookingStatusFromRow({ category: "dinner", external: null, bookingStatus: undefined, notes: "✅ Booked for 2 people." })).toBe("booked");
    expect(bookingStatusFromRow({ category: "dinner", external: null, bookingStatus: null, notes: PLANNED_NOTE })).toBe("pending");
    expect(bookingStatusFromRow({ category: "dinner", external: null, bookingStatus: "booked", notes: PLANNED_NOTE })).toBe("booked");
    // Synced calendar dinners and other categories never get a pill.
    expect(bookingStatusFromRow({ category: "dinner", external: "uid-1", bookingStatus: "pending", notes: null })).toBeNull();
    expect(bookingStatusFromRow({ category: "concert", external: null, bookingStatus: "pending", notes: null })).toBeNull();
  });

  it("finds the restaurant and Maps link of a dinner plan", () => {
    expect(restaurantFromItem(dinner)).toEqual({ name: "Cal Pep", city: "Barcelona" });
    expect(restaurantFromItem({ title: "Dinner at Nomad", location: "Somewhere else" })).toEqual({ name: "Nomad", city: null });
    expect(mapsUrlFromNotes(PLANNED_NOTE)).toBe("https://www.google.com/maps/search/?api=1&query=Cal%20Pep");
    expect(mapsUrlFromNotes("no link")).toBeNull();
  });

  it("the AI concierge saves plans and requests as pending, bookings as booked", () => {
    const place = { name: "Cal Pep", city: "Barcelona", mapsUrl: null };
    const input = { date: "2026-12-04", time: "21:00", partySize: 2 };
    const planned = reservationToPlannerItem(place, { ...input, status: "planned" });
    const requested = reservationToPlannerItem(place, { ...input, status: "requested" });
    const booked = reservationToPlannerItem(place, { ...input, status: "booked" });
    expect(planned.ok && planned.value.bookingStatus).toBe("pending");
    expect(requested.ok && requested.value.bookingStatus).toBe("pending");
    expect(booked.ok && booked.value.bookingStatus).toBe("booked");
  });
});

describe("booking status in SQLite", () => {
  let store: SqliteStore;
  beforeEach(() => {
    store = new SqliteStore(":memory:");
  });
  afterEach(() => store.close());

  it("defaults, keeps the status on edit and clears it when the category changes", async () => {
    const item = await store.insertPlannerItem(USER, dinner);
    expect(item.bookingStatus).toBe("pending");
    const concert = await store.insertPlannerItem(USER, { ...dinner, title: "Concert", category: "concert" });
    expect(concert.bookingStatus).toBeNull();

    await store.setPlannerBookingStatus(USER, item.id, "booked", "✅ Booked for 2 people.");
    const edited = await store.updatePlannerItem(USER, item.id, { ...dinner, startTime: "21:30" });
    expect(edited?.bookingStatus).toBe("booked"); // editing the time doesn't undo the booking
    const moved = await store.updatePlannerItem(USER, item.id, { ...dinner, category: "personal" });
    expect(moved?.bookingStatus).toBeNull();
    const back = await store.updatePlannerItem(USER, item.id, dinner);
    expect(back?.bookingStatus).toBe("pending");
  });

  it("one click marks the dinner, its note and the saved restaurant as booked", async () => {
    const place = await store.insertPlace(USER, {
      name: "Cal Pep", region: "Europe", country: "Spain", city: "Barcelona", category: "restaurant", rating: 5,
      notes: null, mapsUrl: null, googlePlaceId: null, bookingPlatform: null, bookingUrl: null, phone: null, email: null, priceRange: null,
    });
    expect(place.bookingStatus).toBeNull();
    const item = await store.insertPlannerItem(USER, dinner);

    const result = await setDinnerBookingStatus(store, USER, item.id, "booked");
    expect(result).toMatchObject({ ok: true, placesUpdated: 1, item: { bookingStatus: "booked" } });
    const saved = await store.getPlannerItem(USER, item.id);
    expect(saved?.notes).toMatch(/^✅ Booked for 2 people\./);
    expect((await store.getPlace(USER, place.id))?.bookingStatus).toBe("booked");

    await setDinnerBookingStatus(store, USER, item.id, "pending");
    expect((await store.getPlannerItem(USER, item.id))?.notes).toMatch(/not booked yet/);
    expect((await store.getPlace(USER, place.id))?.bookingStatus).toBe("pending");
  });

  it("only works on your own dinners", async () => {
    const concert = await store.insertPlannerItem(USER, { ...dinner, category: "concert" });
    expect((await setDinnerBookingStatus(store, USER, concert.id, "booked")).ok).toBe(false);
    const item = await store.insertPlannerItem(USER, dinner);
    expect((await setDinnerBookingStatus(store, "someone@example.com", item.id, "booked")).ok).toBe(false);
    expect((await store.getPlannerItem(USER, item.id))?.bookingStatus).toBe("pending");
  });

  it("an older database gains the column, and old dinners get a status from their note", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hub-booking-"));
    const file = path.join(dir, "old.db");
    const old = new Database(file);
    old.exec(`CREATE TABLE planner_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL,
      date TEXT NOT NULL, start_time TEXT, end_time TEXT, location TEXT, notes TEXT,
      done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    const add = old.prepare("INSERT INTO planner_items (user_id, title, category, date, notes) VALUES (?, ?, ?, ?, ?)");
    add.run(USER, "Dinner at A", "dinner", "2026-12-01", "✅ Booked via TheFork for 2 people.");
    add.run(USER, "Dinner at B", "dinner", "2026-12-02", PLANNED_NOTE);
    add.run(USER, "Gym", "personal", "2026-12-02", null);
    old.close();

    const upgraded = new SqliteStore(file);
    try {
      const items = await upgraded.listPlannerItems(USER);
      expect(items.map((i) => [i.title, i.bookingStatus])).toEqual([
        ["Dinner at A", "booked"],
        ["Dinner at B", "pending"],
        ["Gym", null],
      ]);
    } finally {
      upgraded.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("booking status in Supabase", () => {
  it("maps the column, and falls back to the note when it's missing", () => {
    const base = { id: 1, user_id: "u", title: "Dinner at X", category: "dinner", date: "2026-12-01", done: false, created_at: "" };
    expect(toPlannerItem({ ...base, booking_status: "booked", notes: null }).bookingStatus).toBe("booked");
    expect(toPlannerItem({ ...base, notes: "✅ Booked for 2 people." }).bookingStatus).toBe("booked"); // no column
    expect(toPlannerItem({ ...base, notes: PLANNED_NOTE }).bookingStatus).toBe("pending");
    expect(toPlannerItem({ ...base, category: "bills", booking_status: "pending" }).bookingStatus).toBeNull();
    expect(toPlace({ id: 1, user_id: "u", name: "X", city: "Y", category: "restaurant", rating: 4, created_at: "", booking_status: "booked" }).bookingStatus).toBe("booked");
    expect(toPlace({ id: 1, user_id: "u", name: "X", city: "Y", category: "restaurant", rating: 4, created_at: "" }).bookingStatus).toBeNull();
  });

  it("recognises PostgREST's “column not found” error", () => {
    expect(isMissingBookingColumn({ code: "PGRST204", message: "Could not find the 'booking_status' column of 'planner_items' in the schema cache" })).toBe(true);
    expect(isMissingBookingColumn({ code: "42703", message: 'column planner_items.booking_status does not exist' })).toBe(true);
    expect(isMissingBookingColumn({ code: "23514", message: "violates check constraint" })).toBe(false);
    expect(isMissingBookingColumn(null)).toBe(false);
  });

  it("still saves a dinner when the live database hasn't got the column yet", async () => {
    const sent: Record<string, unknown>[] = [];
    // A tiny stand-in for the Supabase client: rejects booking_status like an un-migrated database would.
    const fakeDb = {
      from: () => ({
        insert: (row: Record<string, unknown>) => {
          sent.push(row);
          return {
            select: () => ({
              single: async () =>
                "booking_status" in row
                  ? { data: null, error: { code: "PGRST204", message: "Could not find the 'booking_status' column of 'planner_items' in the schema cache" } }
                  : { data: { id: 9, created_at: "", done: false, ...row }, error: null },
            }),
          };
        },
      }),
    } as unknown as SupabaseClient;

    const item = await new SupabaseStore(fakeDb).insertPlannerItem("u", dinner);
    expect(sent).toHaveLength(2);
    expect(sent[0].booking_status).toBe("pending");
    expect(sent[1]).not.toHaveProperty("booking_status");
    expect(item.bookingStatus).toBe("pending"); // read back from the note
  });
});
