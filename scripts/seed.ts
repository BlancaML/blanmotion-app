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
import type { BookingPlatform, NewPlannerItem, NewSavedPlace, PlaceCategory, PriceRange } from "../src/lib/data/types";
import { guessLocation } from "../src/lib/geo";
import { ensureUserSetup } from "../src/lib/services/dashboard";
import { setHabitDone } from "../src/lib/services/habits";
import { setPlannerItemDone } from "../src/lib/services/planner";
import { isDueOn } from "../src/lib/points";

const file = path.resolve(process.cwd(), process.env.SQLITE_PATH ?? "./data/dev.db");
const onlyIfMissing = process.argv.includes("--if-missing");
const userId = process.env.DEMO_ALLOWED_EMAIL ?? "demo@example.com";

type Booking = { platform?: BookingPlatform; phone?: string; email?: string; price?: PriceRange };

// Country and region are filled in from the city (Barcelona → Spain / Europe).
// Phone numbers use an unused "000" range and emails the reserved ".example" domain, so nothing is real.
const place = (
  name: string,
  city: string,
  category: PlaceCategory,
  rating: number,
  notes: string,
  booking?: Booking,
): NewSavedPlace => ({
  name,
  region: guessLocation(city)?.region ?? null,
  country: guessLocation(city)?.country ?? null,
  city,
  category,
  rating,
  notes,
  mapsUrl: null, // the app links to a Google Maps search instead
  googlePlaceId: null,
  bookingPlatform: booking?.platform ?? null,
  bookingUrl: null, // demo restaurants have no real booking page
  phone: booking?.phone ?? null,
  email: booking?.email ?? null,
  priceRange: booking?.price ?? null,
});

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
    DELETE FROM saved_places; DELETE FROM user_settings; DELETE FROM fridge_items;
    DELETE FROM connected_calendars; DELETE FROM google_tokens;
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

  // 5) Saved places around the world: home (Barcelona), the upcoming trip (Lisbon), and favourites
  // from past trips (Tokyo, New York). Restaurant names are made up; the landmarks are real public places.
  const places: NewSavedPlace[] = [
    place("Brasa del Born", "Barcelona", "restaurant", 5, "Grilled fish and seasonal veg. Ask for a terrace table.", { platform: "thefork", price: "$$$" }),
    place("La Taverna de Gràcia", "Barcelona", "restaurant", 4, "Classic tapas, great patatas bravas. Busy at weekends.", { platform: "google", price: "$$" }),
    place("Sushi Mar Barceloneta", "Barcelona", "restaurant", 4, "Sushi and seafood near the beach.", { platform: "sevenrooms", price: "$$$" }),
    place("Casa Verdura", "Barcelona", "restaurant", 3, "Vegetarian set menu, good for lunch.", {
      platform: "phone",
      price: "$",
      phone: "+34 000 000 101",
      email: "hola@casaverdura.example",
    }),
    place("Bar Mirador", "Barcelona", "bar", 4, "Rooftop cocktails at sunset.", { price: "$$" }),
    place("Café Llum", "Barcelona", "cafe", 5, "Best flat white in town; quiet for working."),
    place("Bunkers del Carmel", "Barcelona", "sight", 5, "Sunset views over the whole city. Bring a jacket."),
    place("Parc de la Ciutadella", "Barcelona", "park", 4, "Sunday picnics and rowing boats."),
    place("Tasca do Rio", "Lisbon", "restaurant", 5, "Bacalhau and live fado on Fridays. Reserve ahead.", {
      platform: "phone",
      price: "$$",
      phone: "+351 000 000 201",
      email: "reservas@tascadorio.example",
    }),
    place("Mar Azul Marisqueira", "Lisbon", "restaurant", 4, "Seafood platter to share.", { platform: "thefork", price: "$$$" }),
    place("Pastelaria Estrela", "Lisbon", "cafe", 5, "Pastéis de nata, still warm."),
    place("Miradouro da Senhora do Monte", "Lisbon", "sight", 5, "The best viewpoint for sunset."),
    place("LX Factory", "Lisbon", "shop", 4, "Bookshops and design stores in an old factory."),
    place("Izakaya Hoshi", "Tokyo", "restaurant", 5, "Yakitori and sake; sit at the counter.", { platform: "google", price: "$$" }),
    place("Senso-ji Temple", "Tokyo", "sight", 5, "Go early in the morning before the crowds."),
    place("Luna Trattoria", "New York", "restaurant", 4, "Handmade pasta in the West Village.", { platform: "sevenrooms", price: "$$$" }),
    place("The High Line", "New York", "park", 5, "Walk it from south to north at sunset."),
  ];
  for (const p of places) await store.insertPlace(userId, p);

  // 6) A few things in the fridge, so "Cook with what I have" shows matches straight away.
  for (const name of ["Eggs", "Spinach", "Tomatoes", "Feta", "Pasta", "Onion", "Garlic"]) await store.addFridgeItem(userId, name);

  // 6) Default settings: Demo AI, in-app alerts for the next 7 days.
  await store.updateSettings(userId, { llmProvider: "demo", alertInApp: true, alertDaysAhead: 7 });

  const total = await store.sumPoints(userId);
  store.close();
  console.log(`✓ Seeded ${path.relative(process.cwd(), file)} for ${userId}`);
  console.log(
    `  ${habits.length} habits · ${items.length} planner items · ${places.length} places · ${recs.length} ideas · ${total} points`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
