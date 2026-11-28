// Phase 1 storage: a local SQLite database (one file: data/dev.db).
// This class fulfils the `DataStore` contract from ./types.ts.
// In Phase 2 a `SupabaseStore` will fulfil the same contract.

import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import type { CategoryId } from "../categories";
import type { ISODate } from "../dates";
import { DEFAULT_QUOTES } from "./defaults";
import type {
  DataStore,
  Habit,
  HabitLog,
  NewHabit,
  NewPlannerItem,
  NewPointsEntry,
  NewRecommendation,
  PlannerItem,
  PointsEntry,
  Quote,
  Recommendation,
  RecommendationKind,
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
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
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
  last_shown_at TEXT
);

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

CREATE INDEX IF NOT EXISTS idx_habits_user ON habits (user_id);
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
});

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
    this.ensureQuotes();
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
    filter: { from?: ISODate; to?: ISODate; category?: CategoryId; done?: boolean } = {},
  ) {
    const where = ["user_id = ?"];
    const params: unknown[] = [userId];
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
         ORDER BY date, COALESCE(start_time, '99:99'), id`,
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
        `INSERT INTO planner_items (user_id, title, category, date, start_time, end_time, location, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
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
      );
    return (await this.getPlannerItem(userId, Number(info.lastInsertRowid)))!;
  }

  async setPlannerItemDone(userId: string, id: number, done: boolean) {
    this.db
      .prepare("UPDATE planner_items SET done = ? WHERE user_id = ? AND id = ?")
      .run(done ? 1 : 0, userId, id);
  }

  async deletePlannerItem(userId: string, id: number) {
    this.db.prepare("DELETE FROM planner_items WHERE user_id = ? AND id = ?").run(userId, id);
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
      `INSERT INTO recommendations (user_id, kind, title, description, tag, shown, last_shown_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const now = new Date().toISOString();
    const insertAll = this.db.transaction((rows: NewRecommendation[]) => {
      for (const r of rows) {
        insert.run(userId, r.kind, r.title, r.description, r.tag, r.shown ? 1 : 0, r.shown ? now : null);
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
