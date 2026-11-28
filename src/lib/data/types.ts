// The "contract" for storing and loading data.
//
// The rest of the app ONLY talks to a `DataStore`. It never knows whether the
// data lives in a local SQLite file (Phase 1) or in Supabase Postgres (Phase 2).
// To switch databases we write a second class that fulfils this same contract.
//
// Every method takes `userId` so each person only ever sees their own rows.
// Every method is `async` (returns a Promise) because a cloud database is
// always asynchronous — so the rest of the code won't need to change later.

import type { ISODate } from "../dates";
import type { CategoryId } from "../categories";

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
};

export type NewPlannerItem = Pick<
  PlannerItem,
  "title" | "category" | "date" | "startTime" | "endTime" | "location" | "notes"
>;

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
};

export type NewRecommendation = Pick<Recommendation, "kind" | "title" | "description" | "tag"> & {
  shown?: boolean;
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

export interface DataStore {
  // Habits
  listHabits(userId: string, opts?: { includeArchived?: boolean }): Promise<Habit[]>;
  getHabit(userId: string, habitId: number): Promise<Habit | null>;
  insertHabit(userId: string, habit: NewHabit): Promise<Habit>;
  archiveHabit(userId: string, habitId: number): Promise<void>;

  // Habit check-offs (one row = "habit X was done on date Y")
  listHabitLogs(userId: string, range: { from: ISODate; to: ISODate }): Promise<HabitLog[]>;
  /** Returns true if a new check-off was created (false if it already existed). */
  addHabitLog(userId: string, habitId: number, date: ISODate): Promise<boolean>;
  /** Returns true if a check-off was removed. */
  removeHabitLog(userId: string, habitId: number, date: ISODate): Promise<boolean>;

  // Planner / calendar
  listPlannerItems(
    userId: string,
    filter?: { from?: ISODate; to?: ISODate; category?: CategoryId; done?: boolean },
  ): Promise<PlannerItem[]>;
  getPlannerItem(userId: string, id: number): Promise<PlannerItem | null>;
  insertPlannerItem(userId: string, item: NewPlannerItem): Promise<PlannerItem>;
  setPlannerItemDone(userId: string, id: number, done: boolean): Promise<void>;
  deletePlannerItem(userId: string, id: number): Promise<void>;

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
  sumPoints(userId: string, opts?: { from?: ISODate; to?: ISODate }): Promise<number>;
  listPoints(userId: string, opts?: { limit?: number }): Promise<PointsEntry[]>;

  // Quotes (shared by everyone)
  listQuotes(): Promise<Quote[]>;
}
