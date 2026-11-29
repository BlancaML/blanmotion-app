// The single place that decides WHICH database the app uses (DATA_BACKEND in .env.local):
//   "sqlite"   → a local file (Phase 1, works offline)
//   "supabase" → Supabase Postgres (Phase 2, needed on Cloudflare)
// Each backend is loaded only when it's chosen, so the cloud build never runs the
// SQLite code (which needs a native module Cloudflare doesn't have).

import "server-only";
import type { DataStore } from "./types";

// Keep one SQLite connection alive across hot-reloads during development.
const globalForStore = globalThis as unknown as { __dataStore?: DataStore };

export const getDataBackend = () => (process.env.DATA_BACKEND === "supabase" ? "supabase" : "sqlite");

/** The database for the signed-in person. */
export async function getStore(): Promise<DataStore> {
  if (getDataBackend() === "supabase") {
    // A new client per request: it carries this person's session, so Row Level Security applies.
    const [{ SupabaseStore }, { createSupabaseServerClient }] = await Promise.all([import("./supabase"), import("../supabase/server")]);
    return new SupabaseStore(await createSupabaseServerClient());
  }
  return getSqliteStore();
}

/**
 * The database WITHOUT a signed-in person, for the calendar feed only.
 * Supabase: uses SUPABASE_SERVICE_ROLE_KEY (returns null if it isn't set).
 */
export async function getSystemStore(): Promise<DataStore | null> {
  if (getDataBackend() === "supabase") {
    const [{ SupabaseStore }, { createSupabaseServiceClient }] = await Promise.all([import("./supabase"), import("../supabase/server")]);
    const client = createSupabaseServiceClient();
    return client ? new SupabaseStore(client) : null;
  }
  return getSqliteStore();
}

async function getSqliteStore(): Promise<DataStore> {
  if (globalForStore.__dataStore) return globalForStore.__dataStore;
  const [{ SqliteStore }, path] = await Promise.all([import("./sqlite"), import("node:path")]);
  const file = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.SQLITE_PATH ?? "./data/dev.db");
  globalForStore.__dataStore = new SqliteStore(file);
  return globalForStore.__dataStore;
}

export type * from "./types";
