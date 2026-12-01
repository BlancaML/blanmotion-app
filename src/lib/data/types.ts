// The "contract" for storing and loading data.
//
// The rest of the app ONLY talks to a `DataStore`. It never knows whether the
// data lives in a local SQLite file (Phase 1) or in Supabase Postgres (Phase 2).
// To switch databases we write a second class that fulfils this same contract.
//
// Every method takes `userId` so each person only ever sees their own rows.
// Every method is `async` (returns a Promise) because a cloud database is
// always asynchronous — so the rest of the code won't need to change later.

import type { BookingStatus } from "../booking-status";
import type { ISODate } from "../dates";
import type { CategoryId } from "../categories";
import type { Recipe } from "../recipes";

export type Habit = {
  id: number;
  userId: string;
  name: string;
  icon: string;
  target: string | null; // e.g. "20 pages"
  points: number; // points earned each time it's completed
  daysOfWeek: string; // "0123456" = every day, "12345" = Mon–Fri
  archived: boolean;
  createdAt: string;
};

export type NewHabit = Pick<Habit, "name" | "icon" | "target" | "points" | "daysOfWeek">;

export type HabitLog = { id: number; habitId: number; date: ISODate };

export type PlannerItem = {
  id: number;
  userId: string;
  title: string;
  category: CategoryId;
  date: ISODate;
  startTime: string | null; // "HH:MM"
  endTime: string | null;
  location: string | null;
  notes: string | null;
  done: boolean;
  createdAt: string;
  /** Set for events copied in from a connected Google / Apple calendar (read-mostly: the next sync refreshes them). */
  external: { calendarId: number; uid: string; label: string; color: string } | null;
  /** Restaurants (category "dinner") only: ⏳ "pending" until you've booked a table, then ✅ "booked". null for other events. */
  bookingStatus: BookingStatus | null;
};

export type NewPlannerItem = Pick<
  PlannerItem,
  "title" | "category" | "date" | "startTime" | "endTime" | "location" | "notes"
> & {
  /** Leave out to use the default: "pending" for dinners (or keep the current status when editing), none otherwise. */
  bookingStatus?: BookingStatus | null;
};

export type RecommendationKind = "meal" | "book" | "place";

export type Recommendation = {
  id: number;
  userId: string;
  kind: RecommendationKind;
  title: string;
  description: string;
  tag: string | null;
  favorite: boolean;
  shown: boolean; // currently in "this week's picks"
  lastShownAt: string | null;
  recipe: Recipe | null; // full recipe for meals written by an AI (catalogue meals are looked up by title)
};

export type NewRecommendation = Pick<Recommendation, "kind" | "title" | "description" | "tag"> & {
  shown?: boolean;
  recipe?: Recipe | null;
};

export type PointsEntry = {
  id: number;
  userId: string;
  source: "habit" | "planner" | "bonus";
  refKey: string; // unique key so the same thing can't earn points twice
  points: number;
  description: string;
  date: ISODate;
  createdAt: string;
};

export type NewPointsEntry = Omit<PointsEntry, "id" | "userId" | "createdAt">;

export type Mood = "calm" | "energized" | "focused" | "gentle";

export type Quote = { id: number; text: string; author: string; mood: Mood };

export type PlaceCategory = "restaurant" | "cafe" | "bar" | "sight" | "museum" | "park" | "beach" | "shop" | "ski_resort" | "other";

export type PriceRange = "$" | "$$" | "$$$" | "$$$$";

/** How a restaurant takes reservations. "phone" = no online booking (phone / email only). */
export type BookingPlatform = "google" | "thefork" | "sevenrooms" | "phone";

/** ❤️ "favorite" = a place you've been and love (rated); ✨ "wishlist" = somewhere you'd like to go. */
export type PlaceStatus = "favorite" | "wishlist";

/** A restaurant or spot you've saved, with your own 1–5 star rating. */
export type SavedPlace = {
  id: number;
  userId: string;
  name: string;
  region: string | null; // world region, e.g. "Europe" (see lib/geo.ts)
  country: string | null; // e.g. "Spain"
  city: string; // e.g. "Barcelona"
  category: PlaceCategory;
  rating: number; // 1–5, your personal rating
  notes: string | null;
  mapsUrl: string | null; // optional Google Maps link
  googlePlaceId: string | null; // filled in when saved from Google Places (Phase 2)
  priceRange: PriceRange | null; // "$" (cheap) … "$$$$" (special occasion)
  bookingPlatform: BookingPlatform | null; // null = not known yet (treated like phone / email)
  bookingUrl: string | null; // the restaurant's page on that platform, if you saved it
  phone: string | null;
  email: string | null;
  /** Set from the planner: whether your latest dinner plan here is booked. */
  bookingStatus: BookingStatus | null;
  /** Favourite Places or Wishlist (older places count as favourites). */
  status: PlaceStatus;
  createdAt: string;
};

export type NewSavedPlace = Pick<
  SavedPlace,
  | "name" | "region" | "country" | "city" | "category" | "rating" | "notes" | "mapsUrl" | "googlePlaceId"
  | "bookingPlatform" | "bookingUrl" | "phone" | "email" | "priceRange"
> & {
  /** Leave out for "favorite" on a new place (or to keep the current one when editing). */
  status?: PlaceStatus;
};

/** A trip: a city and dates, with its own packing list (its plans and places are found by city and dates). */
export type Trip = {
  id: number;
  userId: string;
  name: string; // "Edinburgh weekend"
  city: string;
  country: string | null;
  region: string | null;
  startDate: ISODate;
  endDate: ISODate;
  notes: string | null;
  createdAt: string;
};

export type NewTrip = Pick<Trip, "name" | "city" | "country" | "region" | "startDate" | "endDate" | "notes">;

/** One line of a trip's packing checklist. */
export type TripItem = { id: number; tripId: number; text: string; packed: boolean };

/** Thrown when a feature's table doesn't exist yet in the live database (supabase/schema.sql not re-run). */
export class FeatureNotReadyError extends Error {
  constructor(readonly feature: string) {
    super(`${feature} needs one database update: run supabase/schema.sql again in the Supabase SQL editor.`);
    this.name = "FeatureNotReadyError";
  }
}

/** A calendar connected to the planner: one of your Google calendars, or an Apple / other .ics link. */
export type CalendarKind = "google" | "ics";

export type ConnectedCalendar = {
  id: number;
  userId: string;
  kind: CalendarKind;
  externalId: string; // Google calendar id, or the https:// address of the .ics feed
  label: string;
  color: string; // "#4285f4"
  enabled: boolean;
  lastSyncedAt: string | null;
  lastError: string | null; // a friendly message, never a key or status code
};

export type NewConnectedCalendar = Pick<ConnectedCalendar, "kind" | "externalId" | "label" | "color" | "enabled">;
export type CalendarPatch = Partial<Pick<ConnectedCalendar, "label" | "color" | "enabled" | "lastSyncedAt" | "lastError">>;

/** One event read from an outside calendar, already in the planner's shape. */
export type ExternalEvent = {
  uid: string; // stable id: the event's iCalendar UID + its start (so repeats and copies are never imported twice)
  title: string;
  category: CategoryId;
  date: ISODate;
  startTime: string | null;
  endTime: string | null;
  location: string | null;
  notes: string | null;
};

/** Google tokens saved at sign-in, used to read your Google calendars. */
export type GoogleTokens = { accessToken: string | null; refreshToken: string | null; expiresAt: string | null };

export type PlaceFilter = {
  region?: string;
  country?: string;
  city?: string;
  category?: PlaceCategory;
  minRating?: number;
  status?: PlaceStatus;
};

/** One row per city you've saved places in, with its country and region. */
export type PlaceLocation = { region: string | null; country: string | null; city: string; count: number };

/** Which AI helps the dinner concierge. "demo" needs no key and never leaves your computer. */
export type LlmProviderId = "demo" | "claude" | "openai" | "gemini";

export type UserSettings = {
  userId: string;
  llmProvider: LlmProviderId;
  alertInApp: boolean; // the 🔔 menu in the header
  alertBrowser: boolean; // pop-up notifications from the browser
  alertEmailDigest: boolean; // a daily email summary (preview only in Phase 1)
  alertDaysAhead: number; // how far ahead reminders look
  calendarToken: string | null; // secret part of the calendar feed address
  /** Your time zone as your browser last reported it (e.g. "Europe/Madrid"), so "today" is yours everywhere. */
  timeZone: string | null;
};

export type SettingsPatch = Partial<Omit<UserSettings, "userId">>;

export interface DataStore {
  // Habits
  listHabits(userId: string, opts?: { includeArchived?: boolean }): Promise<Habit[]>;
  getHabit(userId: string, habitId: number): Promise<Habit | null>;
  insertHabit(userId: string, habit: NewHabit): Promise<Habit>;
  archiveHabit(userId: string, habitId: number): Promise<void>;
  /** Returns the updated habit, or null if it doesn't exist (or isn't yours). */
  updateHabit(userId: string, habitId: number, habit: NewHabit): Promise<Habit | null>;
  /** Deletes the habit and its check-offs. Returns true if something was deleted. */
  deleteHabit(userId: string, habitId: number): Promise<boolean>;

  // Habit check-offs (one row = "habit X was done on date Y")
  listHabitLogs(userId: string, range: { from: ISODate; to: ISODate }): Promise<HabitLog[]>;
  /** Returns true if a new check-off was created (false if it already existed). */
  addHabitLog(userId: string, habitId: number, date: ISODate): Promise<boolean>;
  /** Returns true if a check-off was removed. */
  removeHabitLog(userId: string, habitId: number, date: ISODate): Promise<boolean>;

  // Planner / calendar
  listPlannerItems(
    userId: string,
    filter?: { from?: ISODate; to?: ISODate; category?: CategoryId; done?: boolean; includeExternal?: boolean; limit?: number },
  ): Promise<PlannerItem[]>;
  getPlannerItem(userId: string, id: number): Promise<PlannerItem | null>;
  insertPlannerItem(userId: string, item: NewPlannerItem): Promise<PlannerItem>;
  setPlannerItemDone(userId: string, id: number, done: boolean): Promise<void>;
  updatePlannerItem(userId: string, id: number, item: NewPlannerItem): Promise<PlannerItem | null>;
  deletePlannerItem(userId: string, id: number): Promise<void>;
  /** Change a dinner's booking status and its note together. */
  setPlannerBookingStatus(userId: string, id: number, status: BookingStatus, notes: string | null): Promise<PlannerItem | null>;
  /** Mark your saved restaurant(s) with this name (and city, if known) as booked / pending. Returns how many changed. */
  setPlaceBookingStatus(userId: string, match: { name: string; city: string | null }, status: BookingStatus): Promise<number>;

  // Saved places (sorted best-rated first)
  listPlaces(userId: string, filter?: PlaceFilter): Promise<SavedPlace[]>;
  getPlace(userId: string, id: number): Promise<SavedPlace | null>;
  insertPlace(userId: string, place: NewSavedPlace): Promise<SavedPlace>;
  updatePlace(userId: string, id: number, place: NewSavedPlace): Promise<SavedPlace | null>;
  deletePlace(userId: string, id: number): Promise<void>;
  /** Move a place between Favourite Places and Wishlist (optionally with your rating once you've been). */
  setPlaceStatus(userId: string, id: number, status: PlaceStatus, rating?: number): Promise<SavedPlace | null>;
  /** How many places you've saved in each city (with its country and region), for the filters. */
  listPlaceLocations(userId: string): Promise<PlaceLocation[]>;

  // Settings (one row per user; defaults are returned if none saved yet)
  getSettings(userId: string): Promise<UserSettings>;
  updateSettings(userId: string, patch: SettingsPatch): Promise<UserSettings>;
  /** Used by the calendar feed, which is opened by calendar apps without a sign-in cookie. */
  findUserIdByCalendarToken(token: string): Promise<string | null>;

  // Connected calendars (Google + Apple / .ics)
  listCalendars(userId: string): Promise<ConnectedCalendar[]>;
  /** Adds a calendar, or updates it if the same one (kind + id/address) is already there. */
  saveCalendar(userId: string, calendar: NewConnectedCalendar): Promise<ConnectedCalendar>;
  updateCalendar(userId: string, id: number, patch: CalendarPatch): Promise<void>;
  /** Removes the calendar and the events it brought into the planner. */
  deleteCalendar(userId: string, id: number): Promise<void>;
  /**
   * Make the planner match this calendar between `from` and `to`: add new events, refresh changed ones
   * (keeping your "done" ticks), remove deleted ones. An event already imported from another calendar
   * (same uid) is not added twice.
   */
  replaceExternalEvents(
    userId: string,
    calendar: Pick<ConnectedCalendar, "id" | "label" | "color">,
    events: ExternalEvent[],
    range: { from: ISODate; to: ISODate },
  ): Promise<{ added: number; updated: number; removed: number; skipped: number }>;
  getGoogleTokens(userId: string): Promise<GoogleTokens | null>;
  saveGoogleTokens(userId: string, tokens: GoogleTokens): Promise<void>;
  /** The sign-in email for this user (Phase 1: the id IS the email). */
  getUserEmail(userId: string): Promise<string | null>;

  // What's in my fridge (ingredient names, A–Z)
  listFridgeItems(userId: string): Promise<string[]>;
  /** Returns true if added (false if it was already there, in any capitalisation). */
  addFridgeItem(userId: string, name: string): Promise<boolean>;
  removeFridgeItem(userId: string, name: string): Promise<void>;

  // Trips (sorted by start date) and their packing lists
  listTrips(userId: string): Promise<Trip[]>;
  getTrip(userId: string, id: number): Promise<Trip | null>;
  insertTrip(userId: string, trip: NewTrip): Promise<Trip>;
  updateTrip(userId: string, id: number, trip: NewTrip): Promise<Trip | null>;
  /** Also deletes its packing list. */
  deleteTrip(userId: string, id: number): Promise<void>;
  listTripItems(userId: string, tripId: number): Promise<TripItem[]>;
  addTripItems(userId: string, tripId: number, texts: string[]): Promise<void>;
  setTripItemPacked(userId: string, itemId: number, packed: boolean): Promise<void>;
  deleteTripItem(userId: string, itemId: number): Promise<void>;

  // Weekly recommendations
  listRecommendations(userId: string, kind?: RecommendationKind): Promise<Recommendation[]>;
  insertRecommendations(userId: string, items: NewRecommendation[]): Promise<void>;
  updateRecommendation(
    userId: string,
    id: number,
    patch: Partial<Pick<Recommendation, "favorite" | "shown" | "lastShownAt">>,
  ): Promise<void>;

  // Points
  /** Returns true if points were added (false if `refKey` was already used). */
  addPoints(userId: string, entry: NewPointsEntry): Promise<boolean>;
  removePoints(userId: string, refKey: string): Promise<void>;
  /** Removes every entry whose key starts with `prefix` (e.g. "habit:3:"). */
  removePointsByPrefix(userId: string, prefix: string): Promise<void>;
  sumPoints(userId: string, opts?: { from?: ISODate; to?: ISODate }): Promise<number>;
  listPoints(userId: string, opts?: { limit?: number }): Promise<PointsEntry[]>;

  // Quotes (shared by everyone)
  listQuotes(): Promise<Quote[]>;
}
