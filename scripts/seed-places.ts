// Adds the curated world places (scripts/data/global-places.ts) to one person's Saved Places in Supabase.
//
//   npm run places:seed -- --email you@example.com            add them
//   npm run places:seed -- --email you@example.com --dry-run  only show what would be added
//
// Uses SUPABASE_SERVICE_ROLE_KEY from .env.local (server-side only, never shared). The person must have
// signed in with Google once, so their account exists. Places already saved (same name + city) are skipped,
// so running it twice is safe.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SupabaseStore } from "../src/lib/data/supabase";
import { validateNewPlace } from "../src/lib/places";
import { getServiceRoleKey, getSupabaseEnv } from "../src/lib/supabase/env";
import { GLOBAL_PLACES } from "./data/global-places";

const args = process.argv.slice(2);
const argValue = (flag: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const email = (argValue("--email") ?? process.env.SEED_EMAIL ?? "").trim().toLowerCase();
const dryRun = args.includes("--dry-run");

const key = (name: string, city: string) =>
  `${name}|${city}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9|]+/g, " ").trim();

async function findUserId(db: SupabaseClient, wanted: string) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Couldn't list Supabase users: ${error.message}`);
    const hit = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (hit) return hit.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function main() {
  if (!email.includes("@")) {
    console.error("Usage: npm run places:seed -- --email you@example.com [--dry-run]");
    process.exit(1);
  }
  const serviceKey = getServiceRoleKey();
  if (!serviceKey) {
    console.error("SUPABASE_SERVICE_ROLE_KEY is missing from .env.local.");
    process.exit(1);
  }
  const db: SupabaseClient = createClient(getSupabaseEnv().url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const userId = await findUserId(db, email);
  if (!userId) {
    console.error(`No Supabase account for ${email}. Sign in with Google once, then run this again.`);
    process.exit(1);
  }

  const store = new SupabaseStore(db);
  const seen = new Set((await store.listPlaces(userId)).map((p) => key(p.name, p.city)));

  let added = 0;
  let skipped = 0;
  for (const place of GLOBAL_PLACES) {
    const checked = validateNewPlace(place);
    if (!checked.ok) throw new Error(`${place.name}: ${checked.error}`);
    const k = key(checked.value.name, checked.value.city);
    if (seen.has(k)) {
      skipped++;
      continue;
    }
    seen.add(k);
    if (!dryRun) await store.insertPlace(userId, checked.value);
    added++;
  }
  console.log(`${dryRun ? "Would add" : "Added"} ${added} places, skipped ${skipped} already saved.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
