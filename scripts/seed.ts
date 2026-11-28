// Fills the local SQLite database with realistic sample data.
//
//   npm run db:seed    → wipes data/dev.db and starts fresh
//   npm run db:ensure  → only seeds if the database doesn't exist yet
//                        (this runs automatically before `npm run dev`)
//
// All dates are relative to TODAY, so the demo always looks current.

import fs from "node:fs";
import path from "node:path";
import { SqliteStore } from "../src/lib/data/sqlite";
import { addDays, todayISO, weekdayOf } from "../src/lib/dates";
import type { CategoryId } from "../src/lib/categories";
import type { NewPlannerItem } from "../src/lib/data/types";
import { ensureUserSetup } from "../src/lib/services/dashboard";
import { setHabitDone } from "../src/lib/services/habits";
import { setPlannerItemDone } from "../src/lib/services/planner";
import { isDueOn } from "../src/lib/points";

const file = path.resolve(process.cwd(), process.env.SQLITE_PATH ?? "./data/dev.db");
const onlyIfMissing = process.argv.includes("--if-missing");
const userId = process.env.DEMO_ALLOWED_EMAIL ?? "demo@example.com";

async function main() {
  if (onlyIfMissing && fs.existsSync(file)) {
    console.log(`✓ Database already exists at ${path.relative(process.cwd(), file)} (run "npm run db:seed" to reset it).`);
    return;
  }

  const store = new SqliteStore(file);
  const today = todayISO();

  // Start from a clean slate. We empty the tables rather than deleting the file,
  // so this is safe to run even while `npm run dev` is running.
  store.db.exec(`
    DELETE FROM points_ledger; DELETE FROM habit_logs; DELETE FROM habits;
    DELETE FROM planner_items; DELETE FROM recommendations;
    DELETE FROM sqlite_sequence WHERE name <> 'quotes';
  `);

  // 1) Starter habits + weekly ideas
  await ensureUserSetup(store, userId);

  // 2) Habit history for the last 2 weeks (a believable, not-perfect record)
  const habits = await store.listHabits(userId);
  for (let daysAgo = 14; daysAgo >= 1; daysAgo--) {
    const date = addDays(today, -daysAgo);
    for (const [index, habit] of habits.entries()) {
      if (!isDueOn(habit.daysOfWeek, date)) continue;
      // Deterministic "random": the same seed always gives the same history.
      const roll = (index * 7 + daysAgo * 13) % 10;
      const recentStreak = daysAgo <= 6 && index % 2 === 1; // some habits on a streak
      if (recentStreak || roll < 7) await setHabitDone(store, userId, habit.id, date, true);
    }
  }
  // Two habits are already done this morning.
  for (const name of ["Drink Water", "Walk the Dog"]) {
    const habit = habits.find((h) => h.name === name);
    if (habit) await setHabitDone(store, userId, habit.id, today, true);
  }

  // 3) Planner items across every category
  const item = (
    offset: number,
    category: CategoryId,
    title: string,
    extra: Partial<NewPlannerItem> = {},
  ): NewPlannerItem => ({
    title,
    category,
    date: addDays(today, offset),
    startTime: null,
    endTime: null,
    location: null,
    notes: null,
    ...extra,
  });

  const items: NewPlannerItem[] = [];
  for (let offset = -3; offset <= 10; offset++) {
    const wd = weekdayOf(addDays(today, offset));
    if (wd >= 1 && wd <= 5) {
      items.push(item(offset, "work", "Working hours", { startTime: "09:00", endTime: "17:00", location: "Home office" }));
    }
  }
  items.push(
    item(0, "groceries", "Weekly grocery run", { startTime: "18:30", notes: "Eggs, spinach, oat milk, coffee, tomatoes, bread" }),
    item(0, "music", "Piano practice", { startTime: "19:30", endTime: "20:15" }),
    item(1, "friends", "Coffee with Ana", { startTime: "10:30", location: "Café Central" }),
    item(2, "personal", "Haircut", { startTime: "11:00", location: "Studio 9 Salon" }),
    item(2, "bills", "Pay electricity bill", { notes: "Around €65 — check the app" }),
    item(2, "music", "Guitar session", { startTime: "18:00", endTime: "19:00" }),
    item(3, "birthday", "Maria's birthday 🎉", { notes: "Send a voice message + order flowers" }),
    item(3, "trip", "Book train tickets to Lisbon", { notes: "Compare morning vs. afternoon trains" }),
    item(4, "dinner", "Dinner at Sakura Sushi", { startTime: "21:00", location: "Sakura Sushi, Main St.", notes: "Table for 4" }),
    item(4, "bills", "Pay rent"),
    item(5, "friends", "Board games night", { startTime: "20:00", location: "Leo's place" }),
    item(6, "place", "Botanical garden", { startTime: "11:00" }),
    item(6, "bills", "Pay internet bill"),
    item(7, "groceries", "Weekly grocery run", { startTime: "18:30" }),
    item(8, "medical", "Dentist check-up", { startTime: "09:30", location: "Smile Dental Clinic" }),
    item(9, "personal", "Renew passport", { startTime: "12:00", location: "Town hall" }),
    item(10, "concert", "Jazz night", { startTime: "21:30", location: "The Blue Room" }),
    item(12, "birthday", "Dad's birthday 🎂", { notes: "Family lunch on Sunday" }),
    item(13, "place", "New modern art museum"),
    item(15, "medical", "Annual blood test", { startTime: "08:00", notes: "Fasting from 22:00 the night before" }),
    item(18, "trip", "Weekend in Lisbon", { location: "Lisbon, Portugal", notes: "Hotel booked. Pack light!" }),
    item(22, "concert", "Indie rock concert", { startTime: "20:30", location: "City Arena" }),
    item(25, "birthday", "Lucía's birthday 🎈"),
    // Recent past items (some finished, one forgotten)
    item(-1, "bills", "Pay phone bill"),
    item(-2, "friends", "Lunch with Sam", { startTime: "13:30", location: "Green Bowl" }),
    item(-3, "medical", "Physio session", { startTime: "17:00" }),
    item(-2, "personal", "Return library books"),
  );

  for (const newItem of items) {
    const saved = await store.insertPlannerItem(userId, newItem);
    const isPast = saved.date < today;
    const forgotten = saved.title === "Return library books";
    if ((isPast && !forgotten) || (saved.date === today && saved.category === "work")) {
      await setPlannerItemDone(store, userId, saved.id, true, saved.date);
    }
  }

  // 4) A couple of favourites
  const recs = await store.listRecommendations(userId);
  for (const title of ["Atomic Habits — James Clear", "Lisbon, Portugal"]) {
    const rec = recs.find((r) => r.title === title);
    if (rec) await store.updateRecommendation(userId, rec.id, { favorite: true });
  }

  const total = await store.sumPoints(userId);
  store.close();
  console.log(`✓ Seeded ${path.relative(process.cwd(), file)} for ${userId}`);
  console.log(`  ${habits.length} habits · ${items.length} planner items · ${recs.length} ideas · ${total} points`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
