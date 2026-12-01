// Phase 1 storage: a local SQLite database (one file: data/dev.db).
// This class fulfils the `DataStore` contract from ./types.ts.
// In Phase 2 a `SupabaseStore` will fulfil the same contract.

import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { bookingStatusFromRow, defaultBookingStatus, isBookingStatus, type BookingStatus } from "../booking-status";
import type { CategoryId } from "../categories";
import type { ISODate } from "../dates";
import { DEFAULT_QUOTES } from "./defaults";
import { guessLocation, regionForCountry } from "../geo";
import { validateRecipe, type Recipe } from "../recipes";
import type {
  BookingPlatform,
  CalendarKind,
  CalendarPatch,
  ConnectedCalendar,
  DataStore,
  ExternalEvent,
  GoogleTokens,
  NewConnectedCalendar,
  PriceRange,
  Habit,
  HabitLog,
  NewHabit,
  NewPlannerItem,
  NewPointsEntry,
  NewRecommendation,
  PlannerItem,
  NewSavedPlace,
  PlaceCategory,
  PlaceFilter,
  PlaceLocation,
  PlaceStatus,
  NewTrip,
  Trip,
  TripItem,
  PointsEntry,
  Quote,
  Recommendation,
  RecommendationKind,
  SavedPlace,
  SettingsPatch,
  UserSettings,
  LlmProviderId,
} from "./types";

// The table definitions. "IF NOT EXISTS" means it's safe to run every start-up.
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS habits (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       TEXT    NOT NULL,
  name          TEXT    NOT NULL,
  icon          TEXT    NOT NULL DEFAULT '✅',
  target        TEXT,
  points        INTEGER NOT NULL DEFAULT 10,
  days_of_week  TEXT    NOT NULL DEFAULT '0123456',
  archived      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS habit_logs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT    NOT NULL,
  habit_id   INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  date       TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (habit_id, date)
);

CREATE TABLE IF NOT EXISTS planner_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT    NOT NULL,
  title      TEXT    NOT NULL,
  category   TEXT    NOT NULL,
  date       TEXT    NOT NULL,
  start_time TEXT,
  end_time   TEXT,
  location   TEXT,
  notes      TEXT,
  done       INTEGER NOT NULL DEFAULT 0,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  external_calendar_id INTEGER,
  external_uid   TEXT,
  external_label TEXT,
  external_color TEXT,
  booking_status TEXT
);

CREATE TABLE IF NOT EXISTS connected_calendars (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        TEXT    NOT NULL,
  kind           TEXT    NOT NULL CHECK (kind IN ('google', 'ics')),
  external_id    TEXT    NOT NULL,
  label          TEXT    NOT NULL,
  color          TEXT    NOT NULL,
  enabled        INTEGER NOT NULL DEFAULT 1,
  last_synced_at TEXT,
  last_error     TEXT,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, kind, external_id)
);

CREATE TABLE IF NOT EXISTS google_tokens (
  user_id       TEXT PRIMARY KEY,
  access_token  TEXT,
  refresh_token TEXT,
  expires_at    TEXT,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recommendations (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       TEXT    NOT NULL,
  kind          TEXT    NOT NULL CHECK (kind IN ('meal', 'book', 'place')),
  title         TEXT    NOT NULL,
  description   TEXT    NOT NULL,
  tag           TEXT,
  favorite      INTEGER NOT NULL DEFAULT 0,
  shown         INTEGER NOT NULL DEFAULT 0,
  last_shown_at TEXT,
  recipe_json   TEXT
);

CREATE TABLE IF NOT EXISTS fridge_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, name COLLATE NOCASE)
);

CREATE TABLE IF NOT EXISTS trips (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL,
  name       TEXT NOT NULL,
  city       TEXT NOT NULL,
  country    TEXT,
  region     TEXT,
  start_date TEXT NOT NULL,
  end_date   TEXT NOT NULL,
  notes      TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS trip_items (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  trip_id INTEGER NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
  text    TEXT NOT NULL,
  packed  INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_trips_user_start ON trips (user_id, start_date);
CREATE INDEX IF NOT EXISTS idx_trip_items_trip ON trip_items (trip_id);

CREATE TABLE IF NOT EXISTS points_ledger (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT    NOT NULL,
  source      TEXT    NOT NULL,
  ref_key     TEXT    NOT NULL,
  points      INTEGER NOT NULL,
  description TEXT    NOT NULL,
  date        TEXT    NOT NULL,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, ref_key)
);

CREATE TABLE IF NOT EXISTS quotes (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  text   TEXT NOT NULL,
  author TEXT NOT NULL,
  mood   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS saved_places (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         TEXT    NOT NULL,
  name            TEXT    NOT NULL,
  region          TEXT,
  country         TEXT,
  city            TEXT    NOT NULL,
  category        TEXT    NOT NULL,
  rating          INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  notes           TEXT,
  maps_url        TEXT,
  google_place_id TEXT,
  price_range     TEXT,
  booking_platform TEXT,
  booking_url     TEXT,
  phone           TEXT,
  email           TEXT,
  booking_status  TEXT,
  status          TEXT    NOT NULL DEFAULT 'favorite' CHECK (status IN ('favorite', 'wishlist')),
  created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id            TEXT    PRIMARY KEY,
  llm_provider       TEXT    NOT NULL DEFAULT 'demo',
  alert_in_app       INTEGER NOT NULL DEFAULT 1,
  alert_browser      INTEGER NOT NULL DEFAULT 0,
  alert_email_digest INTEGER NOT NULL DEFAULT 0,
  alert_days_ahead   INTEGER NOT NULL DEFAULT 7,
  calendar_token     TEXT    UNIQUE,
  time_zone          TEXT,
  updated_at         TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_habits_user ON habits (user_id);
CREATE INDEX IF NOT EXISTS idx_places_user_city ON saved_places (user_id, city);
CREATE INDEX IF NOT EXISTS idx_logs_user_date ON habit_logs (user_id, date);
CREATE INDEX IF NOT EXISTS idx_planner_user_date ON planner_items (user_id, date);
CREATE INDEX IF NOT EXISTS idx_recs_user ON recommendations (user_id, kind);
CREATE INDEX IF NOT EXISTS idx_points_user_date ON points_ledger (user_id, date);
`;

// --- Converting database rows (snake_case, 0/1) into app objects (camelCase, true/false)

type Row = Record<string, unknown>;

const toHabit = (r: Row): Habit => ({
  id: r.id as number,
  userId: r.user_id as string,
  name: r.name as string,
  icon: r.icon as string,
  target: (r.target as string | null) ?? null,
  points: r.points as number,
  daysOfWeek: r.days_of_week as string,
  archived: r.archived === 1,
  createdAt: r.created_at as string,
});

const toPlannerItem = (r: Row): PlannerItem => ({
  id: r.id as number,
  userId: r.user_id as string,
  title: r.title as string,
  category: r.category as CategoryId,
  date: r.date as ISODate,
  startTime: (r.start_time as string | null) ?? null,
  endTime: (r.end_time as string | null) ?? null,
  location: (r.location as string | null) ?? null,
  notes: (r.notes as string | null) ?? null,
  done: r.done === 1,
  createdAt: r.created_at as string,
  external:
    r.external_uid && r.external_calendar_id != null
      ? {
          calendarId: r.external_calendar_id as number,
          uid: r.external_uid as string,
          label: (r.external_label as string | null) ?? "Calendar",
          color: (r.external_color as string | null) ?? "#78716c",
        }
      : null,
  bookingStatus: bookingStatusFromRow({
    category: r.category as string,
    external: r.external_uid,
    bookingStatus: r.booking_status,
    notes: (r.notes as string | null) ?? null,
  }),
});

const toCalendar = (r: Row): ConnectedCalendar => ({
  id: r.id as number,
  userId: r.user_id as string,
  kind: r.kind as CalendarKind,
  externalId: r.external_id as string,
  label: r.label as string,
  color: r.color as string,
  enabled: r.enabled === 1,
  lastSyncedAt: (r.last_synced_at as string | null) ?? null,
  lastError: (r.last_error as string | null) ?? null,
});

const toRecommendation = (r: Row): Recommendation => ({
  id: r.id as number,
  userId: r.user_id as string,
  kind: r.kind as RecommendationKind,
  title: r.title as string,
  description: r.description as string,
  tag: (r.tag as string | null) ?? null,
  favorite: r.favorite === 1,
  shown: r.shown === 1,
  lastShownAt: (r.last_shown_at as string | null) ?? null,
  recipe: parseRecipe(r.recipe_json),
});

function parseRecipe(json: unknown): Recipe | null {
  if (typeof json !== "string" || !json) return null;
  try {
    return validateRecipe(JSON.parse(json));
  } catch {
    return null;
  }
}

const toPointsEntry = (r: Row): PointsEntry => ({
  id: r.id as number,
  userId: r.user_id as string,
  source: r.source as PointsEntry["source"],
  refKey: r.ref_key as string,
  points: r.points as number,
  description: r.description as string,
  date: r.date as ISODate,
  createdAt: r.created_at as string,
});

const toPlace = (r: Row): SavedPlace => ({
  id: r.id as number,
  userId: r.user_id as string,
  name: r.name as string,
  region: (r.region as string | null) ?? null,
  country: (r.country as string | null) ?? null,
  city: r.city as string,
  category: r.category as PlaceCategory,
  rating: r.rating as number,
  notes: (r.notes as string | null) ?? null,
  mapsUrl: (r.maps_url as string | null) ?? null,
  googlePlaceId: (r.google_place_id as string | null) ?? null,
  bookingPlatform: (r.booking_platform as BookingPlatform | null) ?? null,
  bookingUrl: (r.booking_url as string | null) ?? null,
  phone: (r.phone as string | null) ?? null,
  email: (r.email as string | null) ?? null,
  priceRange: (r.price_range as PriceRange | null) ?? null,
  bookingStatus: isBookingStatus(r.booking_status) ? r.booking_status : null,
  status: r.status === "wishlist" ? "wishlist" : "favorite",
  createdAt: r.created_at as string,
});

const toTrip = (r: Row): Trip => ({
  id: r.id as number,
  userId: r.user_id as string,
  name: r.name as string,
  city: r.city as string,
  country: (r.country as string | null) ?? null,
  region: (r.region as string | null) ?? null,
  startDate: r.start_date as ISODate,
  endDate: r.end_date as ISODate,
  notes: (r.notes as string | null) ?? null,
  createdAt: r.created_at as string,
});

const toTripItem = (r: Row): TripItem => ({ id: r.id as number, tripId: r.trip_id as number, text: r.text as string, packed: Boolean(r.packed) });

const placeValues = (p: NewSavedPlace) =>
  [
    p.name, p.region, p.country, p.city, p.category, p.rating, p.notes, p.mapsUrl,
    p.googlePlaceId, p.bookingPlatform, p.bookingUrl, p.phone, p.email, p.priceRange ?? null,
  ] as const;

export const DEFAULT_SETTINGS: Omit<UserSettings, "userId"> = {
  llmProvider: "demo",
  alertInApp: true,
  alertBrowser: false,
  alertEmailDigest: false,
  alertDaysAhead: 7,
  calendarToken: null,
  timeZone: null,
};

const toSettings = (r: Row): UserSettings => ({
  userId: r.user_id as string,
  llmProvider: r.llm_provider as LlmProviderId,
  alertInApp: r.alert_in_app === 1,
  alertBrowser: r.alert_browser === 1,
  alertEmailDigest: r.alert_email_digest === 1,
  alertDaysAhead: r.alert_days_ahead as number,
  calendarToken: (r.calendar_token as string | null) ?? null,
  timeZone: (r.time_zone as string | null) ?? null,
});

/**
 * Fill in country + region for places that don't have them yet, from the city
 * (Barcelona → Spain / Europe) or from the country (Japan → Asia).
 * Places in cities we don't recognise are left as they are; you can add the country by editing them.
 * Returns how many places were updated.
 */
export function backfillPlaceLocations(db: Database.Database): number {
  const rows = db
    .prepare("SELECT id, city, country FROM saved_places WHERE country IS NULL OR region IS NULL")
    .all() as { id: number; city: string; country: string | null }[];
  const update = db.prepare("UPDATE saved_places SET country = ?, region = ? WHERE id = ?");
  let changed = 0;
  for (const row of rows) {
    const guess = guessLocation(row.city);
    const country = row.country ?? guess?.country ?? null;
    const region = regionForCountry(country) ?? (country === guess?.country ? guess?.region : null) ?? null;
    if (country === row.country && !region) continue; // nothing new to add
    update.run(country, region, row.id);
    changed++;
  }
  return changed;
}

export class SqliteStore implements DataStore {
  readonly db: Database.Database;

  /** `filename` is a file path, or ":memory:" for a throwaway database (used in tests). */
  constructor(filename: string) {
    if (filename !== ":memory:") {
      fs.mkdirSync(path.dirname(filename), { recursive: true });
    }
    this.db = new Database(filename);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.db.exec(SCHEMA_SQL);
    this.migrate();
    this.ensureQuotes();
  }

  /**
   * Safe upgrades for databases made by an older version of the app.
   * Only ever ADDS columns (never drops or rewrites data), and runs in one transaction,
   * so an old data/dev.db keeps all its places and just gains the new fields.
   */
  private migrate() {
    const columns = new Set(
      (this.db.prepare("PRAGMA table_info(saved_places)").all() as { name: string }[]).map((c) => c.name),
    );
    const addColumn = (name: string) => {
      if (!columns.has(name)) this.db.exec(`ALTER TABLE saved_places ADD COLUMN ${name} TEXT`);
    };
    this.db.transaction(() => {
      for (const name of ["region", "country", "booking_platform", "booking_url", "phone", "email", "price_range", "booking_status"]) addColumn(name);
      // Favourite Places vs Wishlist: every place saved before this existed is a favourite.
      if (!columns.has("status")) this.db.exec("ALTER TABLE saved_places ADD COLUMN status TEXT NOT NULL DEFAULT 'favorite'");
      const plannerColumns = (this.db.prepare("PRAGMA table_info(planner_items)").all() as { name: string }[]).map((c) => c.name);
      for (const [name, type] of [["external_calendar_id", "INTEGER"], ["external_uid", "TEXT"], ["external_label", "TEXT"], ["external_color", "TEXT"], ["booking_status", "TEXT"]]) {
        if (!plannerColumns.includes(name)) this.db.exec(`ALTER TABLE planner_items ADD COLUMN ${name} ${type}`);
      }
      // Older dinners get a status from their note ("✅ Booked …" → booked, otherwise pending).
      this.db.exec(
        `UPDATE planner_items SET booking_status = CASE WHEN notes LIKE '%✅ Booked%' THEN 'booked' ELSE 'pending' END
         WHERE category = 'dinner' AND external_uid IS NULL AND booking_status IS NULL`,
      );
      // NULLs never clash, so your own items (no uid) are unaffected.
      this.db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_planner_external ON planner_items (user_id, external_uid)");
      const recColumns = (this.db.prepare("PRAGMA table_info(recommendations)").all() as { name: string }[]).map((c) => c.name);
      if (!recColumns.includes("recipe_json")) this.db.exec("ALTER TABLE recommendations ADD COLUMN recipe_json TEXT");
      const settingsColumns = (this.db.prepare("PRAGMA table_info(user_settings)").all() as { name: string }[]).map((c) => c.name);
      if (!settingsColumns.includes("time_zone")) this.db.exec("ALTER TABLE user_settings ADD COLUMN time_zone TEXT");
      backfillPlaceLocations(this.db);
      this.db.exec("CREATE INDEX IF NOT EXISTS idx_places_user_geo ON saved_places (user_id, region, country, city)");
    })();
  }

  private ensureQuotes() {
    const { n } = this.db.prepare("SELECT COUNT(*) AS n FROM quotes").get() as { n: number };
    if (n > 0) return;
    const insert = this.db.prepare("INSERT INTO quotes (text, author, mood) VALUES (?, ?, ?)");
    for (const q of DEFAULT_QUOTES) insert.run(q.text, q.author, q.mood);
  }

  // ---------- Habits ----------

  async listHabits(userId: string, opts: { includeArchived?: boolean } = {}) {
    const sql = opts.includeArchived
      ? "SELECT * FROM habits WHERE user_id = ? ORDER BY id"
      : "SELECT * FROM habits WHERE user_id = ? AND archived = 0 ORDER BY id";
    return (this.db.prepare(sql).all(userId) as Row[]).map(toHabit);
  }

  async getHabit(userId: string, habitId: number) {
    const row = this.db
      .prepare("SELECT * FROM habits WHERE user_id = ? AND id = ?")
      .get(userId, habitId) as Row | undefined;
    return row ? toHabit(row) : null;
  }

  async insertHabit(userId: string, h: NewHabit) {
    const info = this.db
      .prepare(
        `INSERT INTO habits (user_id, name, icon, target, points, days_of_week)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(userId, h.name, h.icon, h.target, h.points, h.daysOfWeek);
    return (await this.getHabit(userId, Number(info.lastInsertRowid)))!;
  }

  async archiveHabit(userId: string, habitId: number) {
    this.db.prepare("UPDATE habits SET archived = 1 WHERE user_id = ? AND id = ?").run(userId, habitId);
  }

  async updateHabit(userId: string, habitId: number, h: NewHabit) {
    this.db
      .prepare(
        `UPDATE habits SET name = ?, icon = ?, target = ?, points = ?, days_of_week = ?
         WHERE user_id = ? AND id = ?`,
      )
      .run(h.name, h.icon, h.target, h.points, h.daysOfWeek, userId, habitId);
    return this.getHabit(userId, habitId);
  }

  async deleteHabit(userId: string, habitId: number) {
    // Check-offs are removed automatically ("ON DELETE CASCADE").
    const info = this.db.prepare("DELETE FROM habits WHERE user_id = ? AND id = ?").run(userId, habitId);
    return info.changes > 0;
  }

  // ---------- Habit logs ----------

  async listHabitLogs(userId: string, range: { from: ISODate; to: ISODate }): Promise<HabitLog[]> {
    const rows = this.db
      .prepare(
        `SELECT id, habit_id, date FROM habit_logs
         WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date`,
      )
      .all(userId, range.from, range.to) as Row[];
    return rows.map((r) => ({ id: r.id as number, habitId: r.habit_id as number, date: r.date as ISODate }));
  }

  async addHabitLog(userId: string, habitId: number, date: ISODate) {
    const info = this.db
      .prepare("INSERT OR IGNORE INTO habit_logs (user_id, habit_id, date) VALUES (?, ?, ?)")
      .run(userId, habitId, date);
    return info.changes > 0;
  }

  async removeHabitLog(userId: string, habitId: number, date: ISODate) {
    const info = this.db
      .prepare("DELETE FROM habit_logs WHERE user_id = ? AND habit_id = ? AND date = ?")
      .run(userId, habitId, date);
    return info.changes > 0;
  }

  // ---------- Planner ----------

  async listPlannerItems(
    userId: string,
    filter: { from?: ISODate; to?: ISODate; category?: CategoryId; done?: boolean; includeExternal?: boolean; limit?: number } = {},
  ) {
    const where = ["user_id = ?"];
    const params: unknown[] = [userId];
    if (filter.includeExternal === false) where.push("external_uid IS NULL");
    if (filter.from) {
      where.push("date >= ?");
      params.push(filter.from);
    }
    if (filter.to) {
      where.push("date <= ?");
      params.push(filter.to);
    }
    if (filter.category) {
      where.push("category = ?");
      params.push(filter.category);
    }
    if (filter.done !== undefined) {
      where.push("done = ?");
      params.push(filter.done ? 1 : 0);
    }
    const rows = this.db
      .prepare(
        `SELECT * FROM planner_items WHERE ${where.join(" AND ")}
         ORDER BY date, COALESCE(start_time, '99:99'), id${filter.limit ? ` LIMIT ${Math.max(1, Math.floor(filter.limit))}` : ""}`,
      )
      .all(...params) as Row[];
    return rows.map(toPlannerItem);
  }

  async getPlannerItem(userId: string, id: number) {
    const row = this.db
      .prepare("SELECT * FROM planner_items WHERE user_id = ? AND id = ?")
      .get(userId, id) as Row | undefined;
    return row ? toPlannerItem(row) : null;
  }

  async insertPlannerItem(userId: string, item: NewPlannerItem) {
    const info = this.db
      .prepare(
        `INSERT INTO planner_items (user_id, title, category, date, start_time, end_time, location, notes, booking_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        userId,
        item.title,
        item.category,
        item.date,
        item.startTime,
        item.endTime,
        item.location,
        item.notes,
        defaultBookingStatus(item.category, item.bookingStatus),
      );
    return (await this.getPlannerItem(userId, Number(info.lastInsertRowid)))!;
  }

  async setPlannerItemDone(userId: string, id: number, done: boolean) {
    this.db
      .prepare("UPDATE planner_items SET done = ? WHERE user_id = ? AND id = ?")
      .run(done ? 1 : 0, userId, id);
  }

  async updatePlannerItem(userId: string, id: number, item: NewPlannerItem) {
    this.db
      .prepare(
        `UPDATE planner_items
         SET title = ?, category = ?, date = ?, start_time = ?, end_time = ?, location = ?, notes = ?,
             -- Dinners keep their status unless a new one is given; other events have none.
             booking_status = CASE WHEN ? = 'dinner' THEN COALESCE(?, booking_status, 'pending') ELSE NULL END
         WHERE user_id = ? AND id = ?`,
      )
      .run(
        item.title, item.category, item.date, item.startTime, item.endTime, item.location, item.notes,
        item.category, isBookingStatus(item.bookingStatus) ? item.bookingStatus : null, userId, id,
      );
    return this.getPlannerItem(userId, id);
  }

  async setPlannerBookingStatus(userId: string, id: number, status: BookingStatus, notes: string | null) {
    this.db
      .prepare("UPDATE planner_items SET booking_status = ?, notes = ? WHERE user_id = ? AND id = ? AND category = 'dinner' AND external_uid IS NULL")
      .run(status, notes, userId, id);
    return this.getPlannerItem(userId, id);
  }

  async setPlaceBookingStatus(userId: string, match: { name: string; city: string | null }, status: BookingStatus) {
    const info = match.city
      ? this.db
          .prepare("UPDATE saved_places SET booking_status = ? WHERE user_id = ? AND lower(name) = lower(?) AND lower(city) = lower(?)")
          .run(status, userId, match.name, match.city)
      : this.db.prepare("UPDATE saved_places SET booking_status = ? WHERE user_id = ? AND lower(name) = lower(?)").run(status, userId, match.name);
    return info.changes;
  }

  async deletePlannerItem(userId: string, id: number) {
    this.db.prepare("DELETE FROM planner_items WHERE user_id = ? AND id = ?").run(userId, id);
  }

  // ---------- Saved places ----------

  async listPlaces(userId: string, filter: PlaceFilter = {}) {
    const where = ["user_id = ?"];
    const params: unknown[] = [userId];
    if (filter.region) {
      where.push("region = ? COLLATE NOCASE");
      params.push(filter.region);
    }
    if (filter.country) {
      where.push("country = ? COLLATE NOCASE");
      params.push(filter.country);
    }
    if (filter.city) {
      where.push("city = ? COLLATE NOCASE");
      params.push(filter.city);
    }
    if (filter.category) {
      where.push("category = ?");
      params.push(filter.category);
    }
    if (filter.minRating) {
      where.push("rating >= ?");
      params.push(filter.minRating);
    }
    if (filter.status) {
      where.push("status = ?");
      params.push(filter.status);
    }
    const rows = this.db
      .prepare(`SELECT * FROM saved_places WHERE ${where.join(" AND ")} ORDER BY rating DESC, name COLLATE NOCASE`)
      .all(...params) as Row[];
    return rows.map(toPlace);
  }

  async getPlace(userId: string, id: number) {
    const row = this.db.prepare("SELECT * FROM saved_places WHERE user_id = ? AND id = ?").get(userId, id) as
      | Row
      | undefined;
    return row ? toPlace(row) : null;
  }

  async insertPlace(userId: string, p: NewSavedPlace) {
    const info = this.db
      .prepare(
        `INSERT INTO saved_places (user_id, name, region, country, city, category, rating, notes, maps_url,
           google_place_id, booking_platform, booking_url, phone, email, price_range, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(userId, ...placeValues(p), p.status === "wishlist" ? "wishlist" : "favorite");
    return (await this.getPlace(userId, Number(info.lastInsertRowid)))!;
  }

  async updatePlace(userId: string, id: number, p: NewSavedPlace) {
    this.db
      .prepare(
        `UPDATE saved_places SET name = ?, region = ?, country = ?, city = ?, category = ?, rating = ?, notes = ?,
           maps_url = ?, google_place_id = ?, booking_platform = ?, booking_url = ?, phone = ?, email = ?, price_range = ?,
           status = COALESCE(?, status)
         WHERE user_id = ? AND id = ?`,
      )
      .run(...placeValues(p), p.status ?? null, userId, id);
    return this.getPlace(userId, id);
  }

  async setPlaceStatus(userId: string, id: number, status: PlaceStatus, rating?: number) {
    this.db
      .prepare("UPDATE saved_places SET status = ?, rating = COALESCE(?, rating) WHERE user_id = ? AND id = ?")
      .run(status, rating ?? null, userId, id);
    return this.getPlace(userId, id);
  }

  async deletePlace(userId: string, id: number) {
    this.db.prepare("DELETE FROM saved_places WHERE user_id = ? AND id = ?").run(userId, id);
  }

  async listPlaceLocations(userId: string) {
    return this.db
      .prepare(
        `SELECT MIN(region) AS region, MIN(country) AS country, MIN(city) AS city, COUNT(*) AS count
         FROM saved_places WHERE user_id = ?
         GROUP BY region COLLATE NOCASE, country COLLATE NOCASE, city COLLATE NOCASE
         ORDER BY count DESC, city`,
      )
      .all(userId) as PlaceLocation[];
  }

  // ---------- Settings ----------

  async getSettings(userId: string): Promise<UserSettings> {
    const row = this.db.prepare("SELECT * FROM user_settings WHERE user_id = ?").get(userId) as Row | undefined;
    return row ? toSettings(row) : { userId, ...DEFAULT_SETTINGS };
  }

  async updateSettings(userId: string, patch: SettingsPatch) {
    const next = { ...(await this.getSettings(userId)), ...patch };
    this.db
      .prepare(
        `INSERT INTO user_settings
           (user_id, llm_provider, alert_in_app, alert_browser, alert_email_digest, alert_days_ahead, calendar_token, time_zone, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT (user_id) DO UPDATE SET
           llm_provider = excluded.llm_provider,
           alert_in_app = excluded.alert_in_app,
           alert_browser = excluded.alert_browser,
           alert_email_digest = excluded.alert_email_digest,
           alert_days_ahead = excluded.alert_days_ahead,
           calendar_token = excluded.calendar_token,
           time_zone = excluded.time_zone,
           updated_at = excluded.updated_at`,
      )
      .run(
        userId,
        next.llmProvider,
        next.alertInApp ? 1 : 0,
        next.alertBrowser ? 1 : 0,
        next.alertEmailDigest ? 1 : 0,
        next.alertDaysAhead,
        next.calendarToken,
        next.timeZone,
      );
    return this.getSettings(userId);
  }

  async findUserIdByCalendarToken(token: string) {
    if (!token) return null;
    const row = this.db.prepare("SELECT user_id FROM user_settings WHERE calendar_token = ?").get(token) as
      | { user_id: string }
      | undefined;
    return row?.user_id ?? null;
  }

  // ---------- Connected calendars ----------

  async listCalendars(userId: string) {
    const rows = this.db
      .prepare("SELECT * FROM connected_calendars WHERE user_id = ? ORDER BY kind, label COLLATE NOCASE")
      .all(userId) as Row[];
    return rows.map(toCalendar);
  }

  async saveCalendar(userId: string, c: NewConnectedCalendar) {
    this.db
      .prepare(
        `INSERT INTO connected_calendars (user_id, kind, external_id, label, color, enabled)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (user_id, kind, external_id) DO UPDATE SET
           label = excluded.label, color = excluded.color, enabled = excluded.enabled`,
      )
      .run(userId, c.kind, c.externalId, c.label, c.color, c.enabled ? 1 : 0);
    const row = this.db
      .prepare("SELECT * FROM connected_calendars WHERE user_id = ? AND kind = ? AND external_id = ?")
      .get(userId, c.kind, c.externalId) as Row;
    return toCalendar(row);
  }

  async updateCalendar(userId: string, id: number, patch: CalendarPatch) {
    const columns: Record<keyof CalendarPatch, string> = {
      label: "label",
      color: "color",
      enabled: "enabled",
      lastSyncedAt: "last_synced_at",
      lastError: "last_error",
    };
    const sets: string[] = [];
    const params: unknown[] = [];
    for (const [key, column] of Object.entries(columns) as [keyof CalendarPatch, string][]) {
      if (patch[key] === undefined) continue;
      sets.push(`${column} = ?`);
      params.push(typeof patch[key] === "boolean" ? (patch[key] ? 1 : 0) : patch[key]);
    }
    if (sets.length === 0) return;
    this.db.prepare(`UPDATE connected_calendars SET ${sets.join(", ")} WHERE user_id = ? AND id = ?`).run(...params, userId, id);
    if (patch.label !== undefined || patch.color !== undefined) {
      const cal = this.db.prepare("SELECT label, color FROM connected_calendars WHERE user_id = ? AND id = ?").get(userId, id) as
        | { label: string; color: string }
        | undefined;
      if (cal) {
        this.db
          .prepare("UPDATE planner_items SET external_label = ?, external_color = ? WHERE user_id = ? AND external_calendar_id = ?")
          .run(cal.label, cal.color, userId, id);
      }
    }
  }

  async deleteCalendar(userId: string, id: number) {
    this.db.transaction(() => {
      this.db.prepare("DELETE FROM planner_items WHERE user_id = ? AND external_calendar_id = ?").run(userId, id);
      this.db.prepare("DELETE FROM connected_calendars WHERE user_id = ? AND id = ?").run(userId, id);
    })();
  }

  async replaceExternalEvents(
    userId: string,
    calendar: Pick<ConnectedCalendar, "id" | "label" | "color">,
    events: ExternalEvent[],
    range: { from: ISODate; to: ISODate },
  ) {
    const result = { added: 0, updated: 0, removed: 0, skipped: 0 };
    const owner = this.db.prepare("SELECT id, external_calendar_id AS cal FROM planner_items WHERE user_id = ? AND external_uid = ?");
    const insert = this.db.prepare(
      `INSERT INTO planner_items (user_id, title, category, date, start_time, end_time, location, notes,
         external_calendar_id, external_uid, external_label, external_color)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    // Updates never touch "done", so your ticks survive every sync.
    const update = this.db.prepare(
      `UPDATE planner_items SET title = ?, date = ?, start_time = ?, end_time = ?, location = ?, notes = ?,
         external_label = ?, external_color = ? WHERE id = ?`,
    );
    this.db.transaction(() => {
      const seen = new Set<string>();
      for (const e of events) {
        if (seen.has(e.uid)) continue;
        seen.add(e.uid);
        const existing = owner.get(userId, e.uid) as { id: number; cal: number } | undefined;
        if (!existing) {
          insert.run(userId, e.title, e.category, e.date, e.startTime, e.endTime, e.location, e.notes, calendar.id, e.uid, calendar.label, calendar.color);
          result.added++;
        } else if (existing.cal === calendar.id) {
          update.run(e.title, e.date, e.startTime, e.endTime, e.location, e.notes, calendar.label, calendar.color, existing.id);
          result.updated++;
        } else {
          result.skipped++; // already imported from another calendar
        }
      }
      // Remove this calendar's events in the range that no longer exist there.
      const mine = this.db
        .prepare("SELECT id, external_uid AS uid FROM planner_items WHERE user_id = ? AND external_calendar_id = ? AND date BETWEEN ? AND ?")
        .all(userId, calendar.id, range.from, range.to) as { id: number; uid: string }[];
      const remove = this.db.prepare("DELETE FROM planner_items WHERE id = ?");
      for (const row of mine) {
        if (!seen.has(row.uid)) {
          remove.run(row.id);
          result.removed++;
        }
      }
    })();
    return result;
  }

  async getGoogleTokens(userId: string): Promise<GoogleTokens | null> {
    const row = this.db.prepare("SELECT * FROM google_tokens WHERE user_id = ?").get(userId) as Row | undefined;
    if (!row) return null;
    return {
      accessToken: (row.access_token as string | null) ?? null,
      refreshToken: (row.refresh_token as string | null) ?? null,
      expiresAt: (row.expires_at as string | null) ?? null,
    };
  }

  async saveGoogleTokens(userId: string, t: GoogleTokens) {
    this.db
      .prepare(
        `INSERT INTO google_tokens (user_id, access_token, refresh_token, expires_at, updated_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT (user_id) DO UPDATE SET
           access_token = excluded.access_token,
           refresh_token = COALESCE(excluded.refresh_token, google_tokens.refresh_token),
           expires_at = excluded.expires_at,
           updated_at = excluded.updated_at`,
      )
      .run(userId, t.accessToken, t.refreshToken, t.expiresAt);
  }

  async getUserEmail(userId: string) {
    return userId.includes("@") ? userId : null;
  }

  // ---------- Trips ----------

  async listTrips(userId: string) {
    return (this.db.prepare("SELECT * FROM trips WHERE user_id = ? ORDER BY start_date, id").all(userId) as Row[]).map(toTrip);
  }

  async getTrip(userId: string, id: number) {
    const row = this.db.prepare("SELECT * FROM trips WHERE user_id = ? AND id = ?").get(userId, id) as Row | undefined;
    return row ? toTrip(row) : null;
  }

  async insertTrip(userId: string, t: NewTrip) {
    const info = this.db
      .prepare("INSERT INTO trips (user_id, name, city, country, region, start_date, end_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(userId, t.name, t.city, t.country, t.region, t.startDate, t.endDate, t.notes);
    return (await this.getTrip(userId, Number(info.lastInsertRowid)))!;
  }

  async updateTrip(userId: string, id: number, t: NewTrip) {
    this.db
      .prepare("UPDATE trips SET name = ?, city = ?, country = ?, region = ?, start_date = ?, end_date = ?, notes = ? WHERE user_id = ? AND id = ?")
      .run(t.name, t.city, t.country, t.region, t.startDate, t.endDate, t.notes, userId, id);
    return this.getTrip(userId, id);
  }

  async deleteTrip(userId: string, id: number) {
    this.db.transaction(() => {
      this.db.prepare("DELETE FROM trip_items WHERE user_id = ? AND trip_id = ?").run(userId, id);
      this.db.prepare("DELETE FROM trips WHERE user_id = ? AND id = ?").run(userId, id);
    })();
  }

  async listTripItems(userId: string, tripId: number) {
    return (this.db.prepare("SELECT * FROM trip_items WHERE user_id = ? AND trip_id = ? ORDER BY id").all(userId, tripId) as Row[]).map(toTripItem);
  }

  async addTripItems(userId: string, tripId: number, texts: string[]) {
    if (!(await this.getTrip(userId, tripId))) throw new Error("Trip not found");
    const insert = this.db.prepare("INSERT INTO trip_items (user_id, trip_id, text) VALUES (?, ?, ?)");
    this.db.transaction(() => {
      for (const text of texts) insert.run(userId, tripId, text);
    })();
  }

  async setTripItemPacked(userId: string, itemId: number, packed: boolean) {
    this.db.prepare("UPDATE trip_items SET packed = ? WHERE user_id = ? AND id = ?").run(packed ? 1 : 0, userId, itemId);
  }

  async deleteTripItem(userId: string, itemId: number) {
    this.db.prepare("DELETE FROM trip_items WHERE user_id = ? AND id = ?").run(userId, itemId);
  }

  // ---------- Fridge ----------

  async listFridgeItems(userId: string) {
    const rows = this.db
      .prepare("SELECT name FROM fridge_items WHERE user_id = ? ORDER BY name COLLATE NOCASE")
      .all(userId) as { name: string }[];
    return rows.map((r) => r.name);
  }

  async addFridgeItem(userId: string, name: string) {
    const info = this.db.prepare("INSERT OR IGNORE INTO fridge_items (user_id, name) VALUES (?, ?)").run(userId, name);
    return info.changes > 0;
  }

  async removeFridgeItem(userId: string, name: string) {
    this.db.prepare("DELETE FROM fridge_items WHERE user_id = ? AND name = ? COLLATE NOCASE").run(userId, name);
  }

  // ---------- Recommendations ----------

  async listRecommendations(userId: string, kind?: RecommendationKind) {
    const rows = (
      kind
        ? this.db.prepare("SELECT * FROM recommendations WHERE user_id = ? AND kind = ? ORDER BY id").all(userId, kind)
        : this.db.prepare("SELECT * FROM recommendations WHERE user_id = ? ORDER BY id").all(userId)
    ) as Row[];
    return rows.map(toRecommendation);
  }

  async insertRecommendations(userId: string, items: NewRecommendation[]) {
    const insert = this.db.prepare(
      `INSERT INTO recommendations (user_id, kind, title, description, tag, shown, last_shown_at, recipe_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const now = new Date().toISOString();
    const insertAll = this.db.transaction((rows: NewRecommendation[]) => {
      for (const r of rows) {
        insert.run(userId, r.kind, r.title, r.description, r.tag, r.shown ? 1 : 0, r.shown ? now : null, r.recipe ? JSON.stringify(r.recipe) : null);
      }
    });
    insertAll(items);
  }

  async updateRecommendation(
    userId: string,
    id: number,
    patch: Partial<Pick<Recommendation, "favorite" | "shown" | "lastShownAt">>,
  ) {
    const sets: string[] = [];
    const params: unknown[] = [];
    if (patch.favorite !== undefined) {
      sets.push("favorite = ?");
      params.push(patch.favorite ? 1 : 0);
    }
    if (patch.shown !== undefined) {
      sets.push("shown = ?");
      params.push(patch.shown ? 1 : 0);
    }
    if (patch.lastShownAt !== undefined) {
      sets.push("last_shown_at = ?");
      params.push(patch.lastShownAt);
    }
    if (sets.length === 0) return;
    this.db
      .prepare(`UPDATE recommendations SET ${sets.join(", ")} WHERE user_id = ? AND id = ?`)
      .run(...params, userId, id);
  }

  // ---------- Points ----------

  async addPoints(userId: string, e: NewPointsEntry) {
    const info = this.db
      .prepare(
        `INSERT OR IGNORE INTO points_ledger (user_id, source, ref_key, points, description, date)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(userId, e.source, e.refKey, e.points, e.description, e.date);
    return info.changes > 0;
  }

  async removePoints(userId: string, refKey: string) {
    this.db.prepare("DELETE FROM points_ledger WHERE user_id = ? AND ref_key = ?").run(userId, refKey);
  }

  async removePointsByPrefix(userId: string, prefix: string) {
    // substr() instead of LIKE, so "_" and "%" in the prefix aren't treated as wildcards.
    this.db
      .prepare("DELETE FROM points_ledger WHERE user_id = ? AND substr(ref_key, 1, ?) = ?")
      .run(userId, prefix.length, prefix);
  }

  async sumPoints(userId: string, opts: { from?: ISODate; to?: ISODate } = {}) {
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(points), 0) AS total FROM points_ledger
         WHERE user_id = ? AND date >= ? AND date <= ?`,
      )
      .get(userId, opts.from ?? "0000-01-01", opts.to ?? "9999-12-31") as { total: number };
    return row.total;
  }

  async listPoints(userId: string, opts: { limit?: number } = {}) {
    const rows = this.db
      .prepare("SELECT * FROM points_ledger WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?")
      .all(userId, opts.limit ?? 20) as Row[];
    return rows.map(toPointsEntry);
  }

  // ---------- Quotes ----------

  async listQuotes() {
    return this.db.prepare("SELECT * FROM quotes ORDER BY id").all() as Quote[];
  }

  close() {
    this.db.close();
  }
}
