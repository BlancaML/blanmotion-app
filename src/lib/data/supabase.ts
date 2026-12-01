// Phase 2 storage: Supabase Postgres (tables in supabase/schema.sql).
// This class fulfils the same `DataStore` contract as SqliteStore, so pages, rules and tests don't change.
//
// It is created per request with the signed-in person's Supabase client, so Row Level Security
// also checks every query in the database. Every query ALSO filters by user_id, so the same class
// is safe with the server-only "service" client (used by the calendar feed, which has no sign-in).

import { bookingStatusFromRow, isBookingStatus, type BookingStatus } from "../booking-status";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CategoryId } from "../categories";
import type { ISODate } from "../dates";
import { validateRecipe } from "../recipes";
import type {
  CalendarKind,
  CalendarPatch,
  ConnectedCalendar,
  DataStore,
  ExternalEvent,
  GoogleTokens,
  Habit,
  HabitLog,
  LlmProviderId,
  NewConnectedCalendar,
  NewHabit,
  NewPlannerItem,
  NewPointsEntry,
  NewRecommendation,
  NewSavedPlace,
  PlaceCategory,
  PlaceFilter,
  PlaceLocation,
  PlaceStatus,
  NewTrip,
  Trip,
  TripItem,
  PlannerItem,
  PointsEntry,
  Quote,
  Recommendation,
  RecommendationKind,
  SavedPlace,
  SettingsPatch,
  UserSettings,
} from "./types";
import { FeatureNotReadyError } from "./types";

type Row = Record<string, unknown>;

let warnedMissingColumn = false;

export class SupabaseError extends Error {
  constructor(action: string, detail: string) {
    super(`Database error while trying to ${action}: ${detail}`);
    this.name = "SupabaseError";
  }
}

const DEFAULT_SETTINGS: Omit<UserSettings, "userId"> = {
  llmProvider: "demo",
  alertInApp: true,
  alertBrowser: false,
  alertEmailDigest: false,
  alertDaysAhead: 7,
  calendarToken: null,
  timeZone: null,
};

// ---------- Rows (snake_case) ↔ app objects (camelCase) ----------

const id = (v: unknown) => Number(v);
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

export const toHabit = (r: Row): Habit => ({
  id: id(r.id),
  userId: String(r.user_id),
  name: String(r.name),
  icon: String(r.icon),
  target: str(r.target),
  points: Number(r.points),
  daysOfWeek: String(r.days_of_week),
  archived: Boolean(r.archived),
  createdAt: String(r.created_at),
});

export const toPlannerItem = (r: Row): PlannerItem => ({
  id: id(r.id),
  userId: String(r.user_id),
  title: String(r.title),
  category: r.category as CategoryId,
  date: String(r.date) as ISODate,
  startTime: str(r.start_time),
  endTime: str(r.end_time),
  location: str(r.location),
  notes: str(r.notes),
  done: Boolean(r.done),
  createdAt: String(r.created_at),
  external:
    r.external_uid && r.external_calendar_id != null
      ? {
          calendarId: id(r.external_calendar_id),
          uid: String(r.external_uid),
          label: str(r.external_label) ?? "Calendar",
          color: str(r.external_color) ?? "#78716c",
        }
      : null,
  // If the live database doesn't have booking_status yet, the status is read back from the note.
  bookingStatus: bookingStatusFromRow({ category: String(r.category), external: r.external_uid, bookingStatus: r.booking_status, notes: str(r.notes) }),
});

export const toRecommendation = (r: Row): Recommendation => ({
  id: id(r.id),
  userId: String(r.user_id),
  kind: r.kind as RecommendationKind,
  title: String(r.title),
  description: String(r.description),
  tag: str(r.tag),
  favorite: Boolean(r.favorite),
  shown: Boolean(r.shown),
  lastShownAt: str(r.last_shown_at),
  recipe: r.recipe_json ? validateRecipe(typeof r.recipe_json === "string" ? JSON.parse(r.recipe_json) : r.recipe_json) : null,
});

export const toPoints = (r: Row): PointsEntry => ({
  id: id(r.id),
  userId: String(r.user_id),
  source: r.source as PointsEntry["source"],
  refKey: String(r.ref_key),
  points: Number(r.points),
  description: String(r.description),
  date: String(r.date) as ISODate,
  createdAt: String(r.created_at),
});

export const toPlace = (r: Row): SavedPlace => ({
  id: id(r.id),
  userId: String(r.user_id),
  name: String(r.name),
  region: str(r.region),
  country: str(r.country),
  city: String(r.city),
  category: r.category as PlaceCategory,
  rating: Number(r.rating),
  notes: str(r.notes),
  mapsUrl: str(r.maps_url),
  googlePlaceId: str(r.google_place_id),
  priceRange: (str(r.price_range) as SavedPlace["priceRange"]) ?? null,
  bookingPlatform: (str(r.booking_platform) as SavedPlace["bookingPlatform"]) ?? null,
  bookingUrl: str(r.booking_url),
  phone: str(r.phone),
  email: str(r.email),
  bookingStatus: isBookingStatus(r.booking_status) ? r.booking_status : null,
  status: r.status === "wishlist" ? "wishlist" : "favorite",
  createdAt: String(r.created_at),
});

const placeRow = (p: NewSavedPlace) => ({
  name: p.name,
  region: p.region,
  country: p.country,
  city: p.city,
  category: p.category,
  rating: p.rating,
  notes: p.notes,
  maps_url: p.mapsUrl,
  google_place_id: p.googlePlaceId,
  price_range: p.priceRange ?? null,
  booking_platform: p.bookingPlatform,
  booking_url: p.bookingUrl,
  phone: p.phone,
  email: p.email,
});

const plannerRow = (i: NewPlannerItem) => ({
  title: i.title,
  category: i.category,
  date: i.date,
  start_time: i.startTime,
  end_time: i.endTime,
  location: i.location,
  notes: i.notes,
});

/** booking_status to send with an insert / update (left out on an update that should keep the current status). */
const bookingStatusField = (i: NewPlannerItem, mode: "insert" | "update"): { booking_status?: BookingStatus | null } => {
  if (i.category !== "dinner") return { booking_status: null };
  if (isBookingStatus(i.bookingStatus)) return { booking_status: i.bookingStatus };
  return mode === "insert" ? { booking_status: "pending" } : {};
};

/** True when Postgres / PostgREST says this column doesn't exist yet (schema.sql not re-run). */
export const isMissingColumn = (error: { message: string; code?: string } | null, column: string) =>
  Boolean(error && error.message.includes(column) && (error.code === "PGRST204" || error.code === "42703" || /column/i.test(error.message)));

export const isMissingBookingColumn = (error: { message: string; code?: string } | null) => isMissingColumn(error, "booking_status");

/** PostgREST / Postgres says a table doesn't exist yet (e.g. trips before schema.sql is re-run). */
export const isMissingTable = (error: { message: string; code?: string } | null) =>
  Boolean(error && (error.code === "PGRST205" || error.code === "42P01" || /could not find the table|relation .* does not exist/i.test(error.message)));

export const toTrip = (r: Row): Trip => ({
  id: id(r.id),
  userId: String(r.user_id),
  name: String(r.name),
  city: String(r.city),
  country: str(r.country),
  region: str(r.region),
  startDate: String(r.start_date).slice(0, 10),
  endDate: String(r.end_date).slice(0, 10),
  notes: str(r.notes),
  createdAt: String(r.created_at),
});

const tripRow = (t: NewTrip) => ({
  name: t.name,
  city: t.city,
  country: t.country,
  region: t.region,
  start_date: t.startDate,
  end_date: t.endDate,
  notes: t.notes,
});

export const toTripItem = (r: Row): TripItem => ({ id: id(r.id), tripId: id(r.trip_id), text: String(r.text), packed: Boolean(r.packed) });

/** The places.status column (Favourite Places vs Wishlist). */
export const isMissingStatusColumn = (error: { message: string; code?: string } | null) => isMissingColumn(error, "status");

let warnedMissingStatus = false;
function warnMissingStatus() {
  if (warnedMissingStatus) return;
  warnedMissingStatus = true;
  console.warn("[supabase] places.status column missing: re-run supabase/schema.sql to turn on the Wishlist. Every place counts as a favourite meanwhile.");
}

export const toCalendar = (r: Row): ConnectedCalendar => ({
  id: id(r.id),
  userId: String(r.user_id),
  kind: r.kind as CalendarKind,
  externalId: String(r.external_id),
  label: String(r.label),
  color: String(r.color),
  enabled: Boolean(r.enabled),
  lastSyncedAt: str(r.last_synced_at),
  lastError: str(r.last_error),
});

export const toSettings = (r: Row): UserSettings => ({
  userId: String(r.user_id),
  llmProvider: r.llm_provider as LlmProviderId,
  alertInApp: Boolean(r.alert_in_app),
  alertBrowser: Boolean(r.alert_browser),
  alertEmailDigest: Boolean(r.alert_email_digest),
  alertDaysAhead: Number(r.alert_days_ahead),
  calendarToken: str(r.calendar_token),
  timeZone: str(r.time_zone),
});

/** "50%_off" → "50\%\_off": an exact (case-insensitive) match with ilike, no wildcards. */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// ---------- The store ----------

export class SupabaseStore implements DataStore {
  constructor(private readonly db: SupabaseClient) {}

  /** Throw a readable error if Supabase reports one (never includes keys). */
  private check<T>(action: string, result: { data: T; error: { message: string; code?: string } | null }): T {
    if (result.error) throw new SupabaseError(action, result.error.message);
    return result.data;
  }

  /**
   * Run a write that includes booking_status; if the live database hasn't got that column yet,
   * run it again without it (the note still says "not booked yet" / "✅ Booked", so nothing is lost).
   */
  private async withBookingFallback<T>(
    row: Row,
    run: (row: Row) => PromiseLike<{ data: T; error: { message: string; code?: string } | null }>,
  ) {
    const first = await run(row);
    if (!isMissingBookingColumn(first.error) || !("booking_status" in row)) return first;
    if (!warnedMissingColumn) {
      warnedMissingColumn = true;
      console.warn("[supabase] booking_status column missing: re-run supabase/schema.sql. Using the note text meanwhile.");
    }
    const rest = { ...row };
    delete rest.booking_status;
    return run(rest);
  }

  // ---------- Habits ----------

  async listHabits(userId: string, opts: { includeArchived?: boolean } = {}) {
    let q = this.db.from("habits").select("*").eq("user_id", userId);
    if (!opts.includeArchived) q = q.eq("archived", false);
    return (this.check("list habits", await q.order("id")) as Row[]).map(toHabit);
  }

  async getHabit(userId: string, habitId: number) {
    const data = this.check("load a habit", await this.db.from("habits").select("*").eq("user_id", userId).eq("id", habitId).maybeSingle());
    return data ? toHabit(data as Row) : null;
  }

  async insertHabit(userId: string, h: NewHabit) {
    const row = { user_id: userId, name: h.name, icon: h.icon, target: h.target, points: h.points, days_of_week: h.daysOfWeek };
    return toHabit(this.check("add a habit", await this.db.from("habits").insert(row).select().single()) as Row);
  }

  async archiveHabit(userId: string, habitId: number) {
    this.check("archive a habit", await this.db.from("habits").update({ archived: true }).eq("user_id", userId).eq("id", habitId));
  }

  async updateHabit(userId: string, habitId: number, h: NewHabit) {
    const row = { name: h.name, icon: h.icon, target: h.target, points: h.points, days_of_week: h.daysOfWeek };
    const data = this.check("update a habit", await this.db.from("habits").update(row).eq("user_id", userId).eq("id", habitId).select().maybeSingle());
    return data ? toHabit(data as Row) : null;
  }

  async deleteHabit(userId: string, habitId: number) {
    const data = this.check("delete a habit", await this.db.from("habits").delete().eq("user_id", userId).eq("id", habitId).select("id"));
    return (data as Row[]).length > 0;
  }

  // ---------- Habit check-offs ----------

  async listHabitLogs(userId: string, range: { from: ISODate; to: ISODate }): Promise<HabitLog[]> {
    const data = this.check(
      "list check-offs",
      await this.db.from("habit_logs").select("id, habit_id, date").eq("user_id", userId).gte("date", range.from).lte("date", range.to).order("date"),
    ) as Row[];
    return data.map((r) => ({ id: id(r.id), habitId: id(r.habit_id), date: String(r.date) as ISODate }));
  }

  async addHabitLog(userId: string, habitId: number, date: ISODate) {
    const data = this.check(
      "check off a habit",
      await this.db
        .from("habit_logs")
        .upsert({ user_id: userId, habit_id: habitId, date }, { onConflict: "habit_id,date", ignoreDuplicates: true })
        .select("id"),
    ) as Row[];
    return data.length > 0;
  }

  async removeHabitLog(userId: string, habitId: number, date: ISODate) {
    const data = this.check(
      "un-check a habit",
      await this.db.from("habit_logs").delete().eq("user_id", userId).eq("habit_id", habitId).eq("date", date).select("id"),
    ) as Row[];
    return data.length > 0;
  }

  // ---------- Planner ----------

  async listPlannerItems(
    userId: string,
    filter: { from?: ISODate; to?: ISODate; category?: CategoryId; done?: boolean; includeExternal?: boolean; limit?: number } = {},
  ) {
    let q = this.db.from("planner_items").select("*").eq("user_id", userId);
    if (filter.from) q = q.gte("date", filter.from);
    if (filter.to) q = q.lte("date", filter.to);
    if (filter.category) q = q.eq("category", filter.category);
    if (filter.done !== undefined) q = q.eq("done", filter.done);
    if (filter.includeExternal === false) q = q.is("external_uid", null);
    if (filter.limit) q = q.limit(Math.max(1, Math.floor(filter.limit)));
    const rows = (this.check("list planner items", await q.order("date").order("start_time", { nullsFirst: false }).order("id")) as Row[]).map(toPlannerItem);
    return rows;
  }

  async getPlannerItem(userId: string, itemId: number) {
    const data = this.check("load a planner item", await this.db.from("planner_items").select("*").eq("user_id", userId).eq("id", itemId).maybeSingle());
    return data ? toPlannerItem(data as Row) : null;
  }

  async insertPlannerItem(userId: string, item: NewPlannerItem) {
    const row = { user_id: userId, ...plannerRow(item), ...bookingStatusField(item, "insert") };
    return toPlannerItem(
      this.check("add to the planner", await this.withBookingFallback(row, (r) => this.db.from("planner_items").insert(r).select().single())) as Row,
    );
  }

  async setPlannerItemDone(userId: string, itemId: number, done: boolean) {
    this.check("tick off an item", await this.db.from("planner_items").update({ done }).eq("user_id", userId).eq("id", itemId));
  }

  async updatePlannerItem(userId: string, itemId: number, item: NewPlannerItem) {
    const data = this.check(
      "update a planner item",
      await this.withBookingFallback({ ...plannerRow(item), ...bookingStatusField(item, "update") }, (r) =>
        this.db.from("planner_items").update(r).eq("user_id", userId).eq("id", itemId).select().maybeSingle(),
      ),
    );
    return data ? toPlannerItem(data as Row) : null;
  }

  async setPlannerBookingStatus(userId: string, itemId: number, status: BookingStatus, notes: string | null) {
    const data = this.check(
      "update a booking",
      await this.withBookingFallback({ booking_status: status, notes }, (r) =>
        this.db
          .from("planner_items")
          .update(r)
          .eq("user_id", userId)
          .eq("id", itemId)
          .eq("category", "dinner")
          .is("external_uid", null)
          .select()
          .maybeSingle(),
      ),
    );
    return data ? toPlannerItem(data as Row) : null;
  }

  async setPlaceBookingStatus(userId: string, match: { name: string; city: string | null }, status: BookingStatus) {
    let q = this.db.from("places").update({ booking_status: status }).eq("user_id", userId).ilike("name", escapeLike(match.name));
    if (match.city) q = q.ilike("city", escapeLike(match.city));
    const result = await q.select("id");
    if (isMissingBookingColumn(result.error)) return 0; // column not added yet: the planner still works
    return (this.check("update a saved place", result) as Row[]).length;
  }

  async deletePlannerItem(userId: string, itemId: number) {
    this.check("delete a planner item", await this.db.from("planner_items").delete().eq("user_id", userId).eq("id", itemId));
  }

  // ---------- Places ----------

  async listPlaces(userId: string, filter: PlaceFilter = {}) {
    const query = (withStatus: boolean) => {
      let q = this.db.from("places").select("*").eq("user_id", userId);
      if (filter.region) q = q.ilike("region", escapeLike(filter.region));
      if (filter.country) q = q.ilike("country", escapeLike(filter.country));
      if (filter.city) q = q.ilike("city", escapeLike(filter.city));
      if (filter.category) q = q.eq("category", filter.category);
      if (filter.minRating) q = q.gte("rating", filter.minRating);
      if (withStatus && filter.status) q = q.eq("status", filter.status);
      return q.order("rating", { ascending: false });
    };
    let result = await query(true);
    if (filter.status && isMissingStatusColumn(result.error)) {
      warnMissingStatus();
      result = await query(false);
    }
    const rows = (this.check("list places", result) as Row[]).map(toPlace).filter((p) => !filter.status || p.status === filter.status);
    // Same order as SQLite: best rated first, then A–Z ignoring capitals.
    return rows.sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  }

  async getPlace(userId: string, placeId: number) {
    const data = this.check("load a place", await this.db.from("places").select("*").eq("user_id", userId).eq("id", placeId).maybeSingle());
    return data ? toPlace(data as Row) : null;
  }

  /** A place write that includes `status`; without the column yet, it's saved without it (as a favourite). */
  private async withStatusFallback<T>(row: Row, run: (row: Row) => PromiseLike<{ data: T; error: { message: string; code?: string } | null }>) {
    const first = await run(row);
    if (!("status" in row) || !isMissingStatusColumn(first.error)) return first;
    warnMissingStatus();
    const rest = { ...row };
    delete rest.status;
    return run(rest);
  }

  async insertPlace(userId: string, p: NewSavedPlace) {
    const row = { user_id: userId, ...placeRow(p), status: p.status ?? "favorite" };
    return toPlace(this.check("save a place", await this.withStatusFallback(row, (r) => this.db.from("places").insert(r).select().single())) as Row);
  }

  async updatePlace(userId: string, placeId: number, p: NewSavedPlace) {
    const row: Row = { ...placeRow(p), ...(p.status ? { status: p.status } : {}) };
    const data = this.check(
      "update a place",
      await this.withStatusFallback(row, (r) => this.db.from("places").update(r).eq("user_id", userId).eq("id", placeId).select().maybeSingle()),
    );
    return data ? toPlace(data as Row) : null;
  }

  async setPlaceStatus(userId: string, placeId: number, status: PlaceStatus, rating?: number) {
    const row: Row = { status, ...(rating ? { rating } : {}) };
    const result = await this.db.from("places").update(row).eq("user_id", userId).eq("id", placeId).select().maybeSingle();
    if (isMissingStatusColumn(result.error)) {
      warnMissingStatus();
      throw new SupabaseError("move a place", "the Wishlist needs one database update: run supabase/schema.sql again in the Supabase SQL editor");
    }
    const data = this.check("move a place", result);
    return data ? toPlace(data as Row) : null;
  }

  async deletePlace(userId: string, placeId: number) {
    this.check("delete a place", await this.db.from("places").delete().eq("user_id", userId).eq("id", placeId));
  }

  async listPlaceLocations(userId: string): Promise<PlaceLocation[]> {
    const rows = this.check("list place locations", await this.db.from("places").select("region, country, city").eq("user_id", userId)) as Row[];
    const groups = new Map<string, PlaceLocation>();
    for (const r of rows) {
      const key = [r.region, r.country, r.city].map((v) => String(v ?? "").toLowerCase()).join("|");
      const g = groups.get(key) ?? { region: str(r.region), country: str(r.country), city: String(r.city), count: 0 };
      g.count++;
      groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
  }

  // ---------- Settings ----------

  async getSettings(userId: string): Promise<UserSettings> {
    const data = this.check("load settings", await this.db.from("user_settings").select("*").eq("user_id", userId).maybeSingle());
    return data ? toSettings(data as Row) : { userId, ...DEFAULT_SETTINGS };
  }

  async updateSettings(userId: string, patch: SettingsPatch) {
    const next = { ...(await this.getSettings(userId)), ...patch };
    const row = {
      user_id: userId,
      llm_provider: next.llmProvider,
      alert_in_app: next.alertInApp,
      alert_browser: next.alertBrowser,
      alert_email_digest: next.alertEmailDigest,
      alert_days_ahead: next.alertDaysAhead,
      calendar_token: next.calendarToken,
      time_zone: next.timeZone,
      updated_at: new Date().toISOString(),
    };
    let result = await this.db.from("user_settings").upsert(row, { onConflict: "user_id" });
    // Live database without the time_zone column yet (schema.sql not re-run): save the rest.
    if (isMissingColumn(result.error, "time_zone")) {
      const rest: Row = { ...row };
      delete rest.time_zone;
      result = await this.db.from("user_settings").upsert(rest, { onConflict: "user_id" });
    }
    this.check("save settings", result);
    return this.getSettings(userId);
  }

  /** Needs the service client (the feed has no sign-in, so RLS would hide every row). */
  async findUserIdByCalendarToken(token: string) {
    if (!token) return null;
    const data = this.check("check a calendar feed", await this.db.from("user_settings").select("user_id").eq("calendar_token", token).maybeSingle());
    return data ? String((data as Row).user_id) : null;
  }

  // ---------- Connected calendars ----------

  async listCalendars(userId: string) {
    const data = this.check("list calendars", await this.db.from("connected_calendars").select("*").eq("user_id", userId).order("kind").order("label")) as Row[];
    return data.map(toCalendar);
  }

  async saveCalendar(userId: string, c: NewConnectedCalendar) {
    const row = { user_id: userId, kind: c.kind, external_id: c.externalId, label: c.label, color: c.color, enabled: c.enabled };
    return toCalendar(
      this.check("save a calendar", await this.db.from("connected_calendars").upsert(row, { onConflict: "user_id,kind,external_id" }).select().single()) as Row,
    );
  }

  async updateCalendar(userId: string, calendarId: number, patch: CalendarPatch) {
    const row: Row = {};
    if (patch.label !== undefined) row.label = patch.label;
    if (patch.color !== undefined) row.color = patch.color;
    if (patch.enabled !== undefined) row.enabled = patch.enabled;
    if (patch.lastSyncedAt !== undefined) row.last_synced_at = patch.lastSyncedAt;
    if (patch.lastError !== undefined) row.last_error = patch.lastError;
    if (Object.keys(row).length === 0) return;
    this.check("update a calendar", await this.db.from("connected_calendars").update(row).eq("user_id", userId).eq("id", calendarId));
    if (row.label !== undefined || row.color !== undefined) {
      const cal = this.check("load a calendar", await this.db.from("connected_calendars").select("label, color").eq("user_id", userId).eq("id", calendarId).maybeSingle()) as Row | null;
      if (cal) {
        this.check(
          "relabel synced events",
          await this.db.from("planner_items").update({ external_label: cal.label, external_color: cal.color }).eq("user_id", userId).eq("external_calendar_id", calendarId),
        );
      }
    }
  }

  async deleteCalendar(userId: string, calendarId: number) {
    this.check("remove synced events", await this.db.from("planner_items").delete().eq("user_id", userId).eq("external_calendar_id", calendarId));
    this.check("remove a calendar", await this.db.from("connected_calendars").delete().eq("user_id", userId).eq("id", calendarId));
  }

  async replaceExternalEvents(
    userId: string,
    calendar: Pick<ConnectedCalendar, "id" | "label" | "color">,
    events: ExternalEvent[],
    range: { from: ISODate; to: ISODate },
  ) {
    const result = { added: 0, updated: 0, removed: 0, skipped: 0 };
    const unique = [...new Map(events.map((e) => [e.uid, e])).values()];
    // Who already owns each uid (this calendar, another one, or nobody)?
    const owners = new Map<string, { id: number; cal: number }>();
    for (let i = 0; i < unique.length; i += 200) {
      const chunk = unique.slice(i, i + 200).map((e) => e.uid);
      const rows = this.check(
        "check synced events",
        await this.db.from("planner_items").select("id, external_uid, external_calendar_id").eq("user_id", userId).in("external_uid", chunk),
      ) as Row[];
      for (const r of rows) owners.set(String(r.external_uid), { id: id(r.id), cal: id(r.external_calendar_id) });
    }
    const mine = unique.filter((e) => {
      const owner = owners.get(e.uid);
      if (owner && owner.cal !== calendar.id) {
        result.skipped++;
        return false;
      }
      if (owner) result.updated++;
      else result.added++;
      return true;
    });
    // Upsert never sends "done", so your ticks survive every sync.
    const rows = mine.map((e) => ({
      user_id: userId,
      title: e.title,
      category: e.category,
      date: e.date,
      start_time: e.startTime,
      end_time: e.endTime,
      location: e.location,
      notes: e.notes,
      external_calendar_id: calendar.id,
      external_uid: e.uid,
      external_label: calendar.label,
      external_color: calendar.color,
    }));
    for (let i = 0; i < rows.length; i += 200) {
      this.check("save synced events", await this.db.from("planner_items").upsert(rows.slice(i, i + 200), { onConflict: "user_id,external_uid" }));
    }
    // Remove this calendar's events in the range that no longer exist there.
    const existing = this.check(
      "list synced events",
      await this.db
        .from("planner_items")
        .select("id, external_uid")
        .eq("user_id", userId)
        .eq("external_calendar_id", calendar.id)
        .gte("date", range.from)
        .lte("date", range.to),
    ) as Row[];
    const keep = new Set(mine.map((e) => e.uid));
    const stale = existing.filter((r) => !keep.has(String(r.external_uid))).map((r) => id(r.id));
    for (let i = 0; i < stale.length; i += 200) {
      this.check("remove old synced events", await this.db.from("planner_items").delete().eq("user_id", userId).in("id", stale.slice(i, i + 200)));
    }
    result.removed = stale.length;
    return result;
  }

  async getGoogleTokens(userId: string): Promise<GoogleTokens | null> {
    const data = this.check("load Google access", await this.db.from("google_tokens").select("*").eq("user_id", userId).maybeSingle()) as Row | null;
    if (!data) return null;
    return { accessToken: str(data.access_token), refreshToken: str(data.refresh_token), expiresAt: str(data.expires_at) };
  }

  async saveGoogleTokens(userId: string, t: GoogleTokens) {
    const row: Row = { user_id: userId, access_token: t.accessToken, expires_at: t.expiresAt, updated_at: new Date().toISOString() };
    // Google only sends a refresh token sometimes: keep the old one when there's no new one.
    if (t.refreshToken) row.refresh_token = t.refreshToken;
    this.check("save Google access", await this.db.from("google_tokens").upsert(row, { onConflict: "user_id" }));
  }

  async getUserEmail(userId: string) {
    const data = this.check("load a profile", await this.db.from("profiles").select("email").eq("id", userId).maybeSingle()) as Row | null;
    return data ? str(data.email) : null;
  }

  // ---------- Trips ----------

  /** Like check(), but a missing trips table (schema.sql not re-run yet) becomes a friendly FeatureNotReadyError. */
  private checkTrips<T>(action: string, result: { data: T; error: { message: string; code?: string } | null }): T {
    if (isMissingTable(result.error)) throw new FeatureNotReadyError("Trips");
    return this.check(action, result);
  }

  async listTrips(userId: string) {
    const rows = this.checkTrips("list trips", await this.db.from("trips").select("*").eq("user_id", userId).order("start_date").order("id")) as Row[];
    return rows.map(toTrip);
  }

  async getTrip(userId: string, tripId: number) {
    const data = this.checkTrips("load a trip", await this.db.from("trips").select("*").eq("user_id", userId).eq("id", tripId).maybeSingle());
    return data ? toTrip(data as Row) : null;
  }

  async insertTrip(userId: string, t: NewTrip) {
    return toTrip(this.checkTrips("save a trip", await this.db.from("trips").insert({ user_id: userId, ...tripRow(t) }).select().single()) as Row);
  }

  async updateTrip(userId: string, tripId: number, t: NewTrip) {
    const data = this.checkTrips("update a trip", await this.db.from("trips").update(tripRow(t)).eq("user_id", userId).eq("id", tripId).select().maybeSingle());
    return data ? toTrip(data as Row) : null;
  }

  async deleteTrip(userId: string, tripId: number) {
    // The packing list goes with it (on delete cascade).
    this.checkTrips("delete a trip", await this.db.from("trips").delete().eq("user_id", userId).eq("id", tripId));
  }

  async listTripItems(userId: string, tripId: number) {
    const rows = this.checkTrips("load the packing list", await this.db.from("trip_items").select("*").eq("user_id", userId).eq("trip_id", tripId).order("id")) as Row[];
    return rows.map(toTripItem);
  }

  async addTripItems(userId: string, tripId: number, texts: string[]) {
    if (texts.length === 0) return;
    this.checkTrips("add to the packing list", await this.db.from("trip_items").insert(texts.map((text) => ({ user_id: userId, trip_id: tripId, text }))));
  }

  async setTripItemPacked(userId: string, itemId: number, packed: boolean) {
    this.checkTrips("update the packing list", await this.db.from("trip_items").update({ packed }).eq("user_id", userId).eq("id", itemId));
  }

  async deleteTripItem(userId: string, itemId: number) {
    this.checkTrips("update the packing list", await this.db.from("trip_items").delete().eq("user_id", userId).eq("id", itemId));
  }

  // ---------- Fridge ----------

  async listFridgeItems(userId: string) {
    const data = this.check("list your fridge", await this.db.from("fridge_items").select("name").eq("user_id", userId)) as Row[];
    return data.map((r) => String(r.name)).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }

  async addFridgeItem(userId: string, name: string) {
    const result = await this.db.from("fridge_items").insert({ user_id: userId, name });
    if (result.error?.code === "23505") return false; // already there (unique, ignoring capitals)
    this.check("add to your fridge", result);
    return true;
  }

  async removeFridgeItem(userId: string, name: string) {
    this.check("remove from your fridge", await this.db.from("fridge_items").delete().eq("user_id", userId).ilike("name", escapeLike(name)));
  }

  // ---------- Recommendations ----------

  async listRecommendations(userId: string, kind?: RecommendationKind) {
    let q = this.db.from("recommendations").select("*").eq("user_id", userId);
    if (kind) q = q.eq("kind", kind);
    return (this.check("list ideas", await q.order("id")) as Row[]).map(toRecommendation);
  }

  async insertRecommendations(userId: string, items: NewRecommendation[]) {
    if (items.length === 0) return;
    const now = new Date().toISOString();
    const rows = items.map((r) => ({
      user_id: userId,
      kind: r.kind,
      title: r.title,
      description: r.description,
      tag: r.tag,
      shown: Boolean(r.shown),
      last_shown_at: r.shown ? now : null,
      recipe_json: r.recipe ?? null,
    }));
    this.check("add ideas", await this.db.from("recommendations").insert(rows));
  }

  async updateRecommendation(userId: string, recId: number, patch: Partial<Pick<Recommendation, "favorite" | "shown" | "lastShownAt">>) {
    const row: Row = {};
    if (patch.favorite !== undefined) row.favorite = patch.favorite;
    if (patch.shown !== undefined) row.shown = patch.shown;
    if (patch.lastShownAt !== undefined) row.last_shown_at = patch.lastShownAt;
    if (Object.keys(row).length === 0) return;
    this.check("update an idea", await this.db.from("recommendations").update(row).eq("user_id", userId).eq("id", recId));
  }

  // ---------- Points ----------

  async addPoints(userId: string, entry: NewPointsEntry) {
    const data = this.check(
      "add points",
      await this.db
        .from("points_ledger")
        .upsert(
          { user_id: userId, source: entry.source, ref_key: entry.refKey, points: entry.points, description: entry.description, date: entry.date },
          { onConflict: "user_id,ref_key", ignoreDuplicates: true },
        )
        .select("id"),
    ) as Row[];
    return data.length > 0;
  }

  async removePoints(userId: string, refKey: string) {
    this.check("remove points", await this.db.from("points_ledger").delete().eq("user_id", userId).eq("ref_key", refKey));
  }

  async removePointsByPrefix(userId: string, prefix: string) {
    this.check("remove points", await this.db.from("points_ledger").delete().eq("user_id", userId).like("ref_key", `${escapeLike(prefix)}%`));
  }

  async sumPoints(userId: string, opts: { from?: ISODate; to?: ISODate } = {}) {
    let q = this.db.from("points_ledger").select("points").eq("user_id", userId);
    if (opts.from) q = q.gte("date", opts.from);
    if (opts.to) q = q.lte("date", opts.to);
    const data = this.check("add up points", await q) as Row[];
    return data.reduce((sum, r) => sum + Number(r.points), 0);
  }

  async listPoints(userId: string, opts: { limit?: number } = {}) {
    const data = this.check(
      "list points",
      await this.db
        .from("points_ledger")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(opts.limit ?? 20),
    ) as Row[];
    return data.map(toPoints);
  }

  // ---------- Quotes ----------

  async listQuotes(): Promise<Quote[]> {
    const data = this.check("list quotes", await this.db.from("quotes").select("id, text, author, mood").order("id")) as Row[];
    return data.map((r) => ({ id: id(r.id), text: String(r.text), author: String(r.author), mood: r.mood as Quote["mood"] }));
  }
}
