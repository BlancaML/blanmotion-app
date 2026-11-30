// Update your live Supabase database from the terminal:   npm run db:schema
//
// Runs supabase/schema.sql (the same file you'd paste into the Supabase SQL Editor). It's safe to run
// again and again: it only creates what's missing and refreshes the security rules, never deletes data.
//
// Needs SUPABASE_DB_URL in .env.local (it contains your database password, so it must never be committed):
//   Supabase dashboard → Connect → "Session pooler" → copy the address and put your database password in it.
//   SUPABASE_DB_URL=postgresql://postgres.<project>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres

import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

async function main() {
  const url = process.env.SUPABASE_DB_URL?.trim();
  if (!url) {
    console.error(
      [
        "✗ SUPABASE_DB_URL isn't set.",
        "  1. Supabase dashboard → your project → Connect → “Session pooler”.",
        "  2. Copy the postgresql://… address and replace [YOUR-PASSWORD] with your database password",
        "     (Project Settings → Database, if you need to reset it).",
        "  3. Add it to .env.local as SUPABASE_DB_URL=… and run npm run db:schema again.",
      ].join("\n"),
    );
    process.exit(1);
  }
  if (!/^postgres(ql)?:\/\//.test(url) || url.includes("[YOUR-PASSWORD]")) {
    console.error("✗ SUPABASE_DB_URL doesn't look right: it should start with postgresql:// and contain your real database password.");
    process.exit(1);
  }

  const file = path.join(process.cwd(), "supabase/schema.sql");
  const sql = postgres(url, { ssl: "require", max: 1, onnotice: () => {} });
  const host = new URL(url).host; // shown so you know which database was updated (never the password)
  try {
    console.log(`→ Updating ${host} with supabase/schema.sql …`);
    await sql.unsafe(fs.readFileSync(file, "utf8"));
    // Tell Supabase's API to notice new tables / columns straight away.
    await sql`notify pgrst, 'reload schema'`;
    console.log("✓ Database is up to date. Refresh the app.");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`✗ The update failed: ${message.split(url).join("<SUPABASE_DB_URL>")}`);
    if (/password authentication failed/i.test(message)) console.error("  Check the database password in SUPABASE_DB_URL.");
    if (/ENOTFOUND|getaddrinfo/i.test(message)) console.error("  Check the host in SUPABASE_DB_URL (copy it again from Supabase → Connect).");
    process.exitCode = 1;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

void main();
