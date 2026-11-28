// The single place that decides WHICH database the app uses.
// Phase 1: SQLite. Phase 2: add the Supabase branch below — nothing else changes.

import "server-only";
import path from "node:path";
import type { DataStore } from "./types";

// Keep one connection alive across hot-reloads during development.
const globalForStore = globalThis as unknown as { __dataStore?: DataStore };

export async function getStore(): Promise<DataStore> {
  if (globalForStore.__dataStore) return globalForStore.__dataStore;

  const backend = process.env.DATA_BACKEND ?? "sqlite";

  if (backend === "sqlite") {
    const { SqliteStore } = await import("./sqlite");
    const file = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.SQLITE_PATH ?? "./data/dev.db");
    globalForStore.__dataStore = new SqliteStore(file);
    return globalForStore.__dataStore;
  }

  // Phase 2:
  // if (backend === "supabase") {
  //   const { SupabaseStore } = await import("./supabase");
  //   return new SupabaseStore(await createSupabaseServerClient());
  // }

  throw new Error(`Unknown DATA_BACKEND "${backend}". Use "sqlite" for now.`);
}

export type * from "./types";
