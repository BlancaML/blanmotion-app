# 🌿 Daily & Life Hub

A personal web app for **daily habits, life planning and weekly ideas**, all in one calm place.

It was built as an exercise in working with an AI assistant to build, test and understand software. It's done in two phases:

- **Phase 1 (this version):** runs entirely on your computer, with a local test database and a pretend sign-in.
- **Phase 2 (next):** real Google sign-in and a cloud database through Supabase, published online with Cloudflare.

---

## What the app does

| Page | Address | What you can do |
| --- | --- | --- |
| **Sign in** | `/login` | Sign in with the demo account, or try the "blocked" email to see the access-restricted screen. |
| **Today** | `/` | See which habits are due, today's schedule, **Coming up** (everything on your calendar in the next 14 days, every category; multi-day trips shown once), a quote for the day (you can pick a mood), your points, streaks, level and rewards. |
| **Habits** | `/habits` | Check off habits, see the last 7 days (done / to do today / missed / day off) and your ⚡ streaks, add, **edit**, archive or **delete** habits. **📈 Insights**: pick a month to see how much you did, perfect days, your best streak, a calendar shaded by how much you did each day, your best weekday and a bar per habit, plus how many places you've loved. |
| **Planner** | `/planner` | A month calendar plus a 30-day agenda across 15 categories (Working Hours, Birthdays, Bills, Medical, 🍽️ Restaurants, 🍳 Home Cooking, ✈️ Trips, 🥾 Outdoor & Nature, 📚 Readings…). Tapping a category pill jumps to its next upcoming event (or offers **+ Add [category]**). You can add, **edit**, tick off and delete items. Tapping a day shows its agenda right under the calendar, with **+ Add event**. **🔄 Sync your calendars** brings in several Google calendars and any Apple iCloud / .ics calendars. Also has the **🤖 AI restaurant concierge** (lunch or dinner) and your **Restaurant reservations** with ⏳ Pending / ✅ Booked status. |
| **Places** | `/places` | **❤️ Favourite Places** (been there, rated 1–5 ★) and **✨ Wishlist** (where to go next), with one click to move a place between them. An **interactive map** (Leaflet, no key) shows your countries and cities: tap a country to zoom in and filter to it. Compact dropdowns for Region → Country → City, Category and Rating (folded into one **Filters** button on phones). Add places with **Find a place** (Google Places search), saving to Favourites or Wishlist; one-click "🤖 Reserve…" on restaurants. |
| **Trips** | `/trips` | One page per trip: dates and a countdown, every Planner event during the trip (with restaurant ⏳/✅ booking status), your ✨ Wishlist and ❤️ Favourite places in that city, and a 🎒 packing list (starter list suggested for the season and destination). Planning a trip from Ideas creates its page automatically. |
| **Ideas** | `/recommendations` | Meal ideas as **recipe cards** with full recipes, **Add Meal to Planner** and **Add Ingredients to Grocery List**. **✨ Get More Recommendations** asks your chosen AI for new recipes (or rotates the built-in recipe book). **🧊 What's in my fridge** + **Suggest Recipes from My Fridge**: 3–4 everyday recipes using *some* of what you picked (even one ingredient) plus olive oil, salt and pepper; it never comes back empty, even if the AI fails. Books have **📚 Add to Readings** (start and finish dates); places, trips and outdoor ideas have **✨ Save to Wishlist** and **📅 Add to Planner** (start + optional end date, category). |
| **Settings** | `/settings` | Choose the AI provider (Demo AI, Claude, OpenAI or Gemini), alert preferences, an email-digest preview, and calendar download / subscription. |
| **🔔 Alerts** | top bar, every page | Upcoming bills, appointments, reservations, birthdays, concerts and trips (and overdue bills), with a red badge when something is due today. |

### Points, streaks and rewards
- Completing a habit earns its points (5–25). Un-ticking it takes them back.
- Finishing a planner item earns **5 points**.
- Finishing **every habit due today** earns a **+20 "perfect day" bonus**.
- A **streak** counts how many scheduled days in a row you've done a habit. Days the habit isn't scheduled (for example, weekends for "Working Hours") don't break it.
- Lifetime points move you up through levels (🌱 Seedling → 🌿 Sprout → 🌸 Bloom → 🌳 Tree → 🌲 Forest) and unlock little rewards (☕ coffee, 🎬 movie night…).
- **Editing** a habit's points only affects future check-offs. **Archiving** a habit keeps its history and points; **deleting** it removes the habit, its check-offs and the points they earned. Deleting a finished planner item takes back its 5 points.

### 🧭 Layout

A **left sidebar** (240 px) holds the app name, the pages with full labels (Today, Habits, Planner, Places, Ideas) and, pinned at the bottom, **Settings** and your account (email + Sign out). A **slim top bar** shows where you are on the left and the 🔔 alerts and points on the right. On phones the sidebar becomes a drawer behind the ☰ button.

### 🍳 Ideas: recipes and "What's in my fridge"

- **Recipes.** All 18 built-in meals come with prep and cook times, difficulty, servings, ingredients with quantities and steps (`src/lib/recipes.ts`). Recipes an AI writes are checked the same way (`validateRecipe`) and saved with the idea.
- **Fridge.** Your fridge list lives in the `fridge_items` table, so it's still there after a reload. Matching understands plurals and common names (tomatoes = tomato, courgette = zucchini, "Peppers" = bell peppers). Salt, pepper, oil and water are assumed and never counted.
- **AI with a fallback.** "Get More Recommendations" and "Suggest Recipes from My Fridge" use the AI picked in the concierge / Settings. If there's no key or the AI fails, the built-in recipe book answers and a short note says so.
- **Planner + groceries.** A meal becomes a *Home Cooking* item that lasts as long as the recipe. The grocery list only contains what's missing from your fridge.

### 🌍 Saved places around the world (Region → Country → City)

Every place has a **region** (Europe, North America, Latin America, Asia, Middle East & Africa, Oceania), a **country** and a **city**. On the Places page the three filter rows are linked:

- **Region** shows every region you've saved places in, with counts (e.g. `Europe 13`, `Asia 2`, `North America 2`).
- **Country** shows only the countries in the chosen region (or all of them), with counts.
- **City** shows only the cities in the chosen country or region.

Picking a higher level (say *Europe*) clears the levels below it, so you see everything in Europe. Picking a city or country on its own fills in the rows above it. A link with a combination that doesn't fit (e.g. Asia + Spain) quietly drops the part that doesn't match.

In the **Add / Edit a place** form, typing a well-known city (Kyoto) or country (Japan) fills in the rest. For countries the app knows, the region always follows the country, so the filters stay consistent.

**Upgrading an older database is automatic and safe.** When the app opens a `data/dev.db` made by an earlier version, it only *adds* the new columns (it never deletes or rewrites anything) and fills in the country and region from the city (Barcelona → Spain / Europe, Lisbon → Portugal / Europe). A place in a city it doesn't recognise keeps working: it just shows "without a country yet" until you edit it.

### 🤖 The AI restaurant concierge: availability first (human-in-the-loop)

Works for lunch or dinner: "lunch for 4 in Lisbon on Sunday at 2" reads as 14:00 and saves a "Lunch at …" plan; with no time, lunch defaults to 14:00 and dinner to 21:00. Lunch and dinner plans both live in the 🍽️ **Restaurants** category.

On the Planner page, pick an AI in the concierge card, type something like *"2 people in Barcelona this Friday at 21:00"*, or name a place: *"Book Circolo Popolare for 2 on Saturday at 21:00"*.

1. **It finds 5 options that match what you asked for, in any city.** It understands cuisines (Japanese, Italian, seafood, tapas, Indian, vegetarian…) and any city ("in Atlanta"), with Gemini confirming which city you meant. First comes a restaurant you named, then your **own saved restaurants** in that place serving that cuisine (highest ★ first). Then new places marked *Suggestion*: Gemini's picks (looked up on Google for real ratings and addresses) and Google's best-rated results for your request, until there are 5. *"Japanese in Atlanta for five tomorrow"* gives O-Ku, Umi, MF Sushi, Momonoki and Nakato in about 2 seconds. It never pads with unrelated places.
2. **It checks table availability first.** Each option shows how it books (**Reserve with Google**, **TheFork**, **SevenRooms** or **Phone / Email only**) and the **free times** around the time you asked for (e.g. `20:30`, `21:00`, `21:30`). Times that clash with your planner are hidden, and the card says so.
   Each card also shows the **price range** (`$`–`$$$$`) and **reviews**: the real Google rating and number of reviews when Google Places is on, an AI's estimate clearly marked "≈ … (Gemini estimate)", or a "Reviews on Google Maps ↗" link. No ratings are made up for real restaurants.
3. **Quick save:** every card has **+ Add to Planner**, which saves "Dinner at …" in one click, marked "📝 not booked yet". Handy in a demo, and you can book later.
4. **Or book it now yourself.** Click a time, then **"1 · Book 21:00 on TheFork ↗"**. This opens the restaurant's booking page (or a search for it, if you haven't saved its link) in a new tab, where you finish the booking.
5. **You confirm.** Only when you press **"2 · Mark as Booked → Add to Planner"** is a "Dinner at …" item added to your planner, marked "✅ Booked via TheFork". It then shows under *Restaurant reservations*.

**Email / phone only as a fallback.** Only restaurants with **no online booking** (or ones the app doesn't know) show a collapsible **"No online booking — Request via Email / Phone"** box. It has a polite, pre-filled email you can edit, **Copy Email**, **Open in Email App** (a `mailto:` link, so *you* press send) and the phone number. "I've sent the request → Add to Planner" saves it as "⏳ waiting for the restaurant to confirm".

**Why it works this way (human-in-the-loop):** the app **never books, pays, emails or calls anyone by itself**. The AI only ranks options and reads your request, and you make every booking on the restaurant's own platform. The planner only changes when you press a button. When a real AI is used, the app double-checks its answer: the restaurants must be ones you saved, and the date and time must be valid. If anything is off, or the provider can't be reached, it quietly falls back to Demo AI. The AI never invents free times: availability comes from the booking provider, and the planner check always runs on your computer.

**Switching AI (no page jump).** The concierge card has a switcher: **Demo AI · Claude · OpenAI · Gemini**. A **green dot** means it's ready: Demo AI needs no key, and the others are ready when there's a key in `.env.local` or one saved in this browser. A **grey dot** means there's no key yet, so Demo AI answers instead and says so. Your choice is remembered; it's the same setting as on the Settings page.

| Provider | Needs | What gets sent over the internet |
| --- | --- | --- |
| **Demo AI (no key needed)** — the default | Nothing | Nothing. Plain rules running locally. |
| **Claude** (Anthropic) | `ANTHROPIC_API_KEY` | Your request + your saved restaurants (name, city, country, rating, notes). Uses the official `@anthropic-ai/sdk`, model `claude-opus-5-5` (change with `ANTHROPIC_MODEL`). |
| **OpenAI** | `OPENAI_API_KEY` | Same as above. Model `gpt-5-mini` by default (`OPENAI_MODEL`); if that model isn't available to your key (HTTP 404), it automatically retries with `gpt-4o-mini`. |
| **Gemini** (Google) | `GEMINI_API_KEY` | Same as above. Official `generateContent` REST endpoint with structured JSON output, model `gemini-3.5-flash-lite` by default (`GEMINI_MODEL`): it answers in 1–2 s, while Flash often took 18 s or was overloaded on the free plan. If a model is retired (404), overloaded (503) or doesn't answer within 20 s, it tries `gemini-flash-lite-latest`, then `gemini-3.5-flash`, then `gemini-flash-latest`. The concierge also tells the app which city you meant, so any city works (not just the ones the app knows). Both classic `AIza…` keys and the newer `AQ.…` auth keys work (sent in the `x-goog-api-key` header; a brand-new auth key can take a few minutes to start working). Note: `gemini-2.5-flash` now returns 404 for new API keys. |

Your planner is never sent to an AI provider. The OpenAI and Gemini default model names are just starting points: check each provider's current model list and change them in `.env.local` if needed.

**Adding a key:** either put it in `.env.local` (recommended; restart `npm run dev` afterwards), or paste it in Settings → "keep a key in this browser only" (handy for a reviewer trying a model on your machine). A browser key stays in that browser's storage, is sent with each concierge request and is never saved on the server. It's convenient, but any script running on the page could read it, so `.env.local` is safer.

**Real restaurants never get made-up times.** For the curated and AI-suggested restaurants the app doesn't know how they take bookings, so instead of time slots they show **"Find a table on Google Maps ↗"** plus the email / phone request, and an *Already booked → Add to Planner* button.

**About availability in Phase 1:** free times (for your saved restaurants with a booking platform) come from a **demo availability provider**. It gives believable, repeatable times (the same restaurant and date always show the same slots), so you can try the whole flow without any accounts. The demo restaurants are invented, so "Book on TheFork" opens a search rather than a real booking page.

### 🔄 Sync your calendars (Google + Apple)

Planner → **🔄 Sync your calendars** opens one panel for all your calendars:

- **Google calendars (after Google sign-in):** the panel lists every calendar on your Google account (Primary, Work, shared calendars, Birthdays…), each with its colour. Switch on the ones you want: their events are copied into the planner with a small coloured badge. Switching one off removes its events. This uses Google Calendar API v3 with the read-only permission `calendar.readonly` that Google sign-in asks for. In local demo mode the panel explains that Google sign-in isn't on yet.
- **Apple iCloud & other calendars:** paste any public calendar link (`webcal://…` or `https://….ics`) with a name, e.g. *Family (iCloud)*. You can add as many as you like (up to 20 calendars in total). The link is checked first: secure links only, never addresses inside your own network.
- **No duplicates:** each event is stored once, keyed by its calendar ID ("UID") and start time. The same event arriving from Google *and* Apple, or a second sync, never doubles up. Your ✓ ticks on synced events survive every sync.
- **Repeating events, time zones and clock changes** are handled (weekly yoga stays at 18:30 after the clocks change). Rare rules such as "second Tuesday of the month" aren't expanded.
- **Sync:** each calendar syncs when you add or switch it on, and **↻ Sync all now** refreshes everything (30 days back to 6 months ahead). Changes you make to a synced event in the planner are replaced at the next sync; edit it in its own calendar instead.

### 📆 Sharing your planner, and alerts

- **Download once:** in the sync panel ("download a one-time .ics file"), or Settings → Calendar. Synced Google / Apple events are left out, so nothing gets duplicated. Double-click the file to add your events to Apple Calendar, or import it in Google Calendar (Settings → Import & export). It covers the last 3 months and the next 12.
- **Subscribe (stays up to date):** Settings → Calendar → **Create my feed address**. Apple Calendar on this Mac can subscribe right away (click "Add to Apple Calendar"). Google Calendar fetches feeds from Google's own servers, which can't reach `localhost`, so that part works once the app is online (Phase 2). The address contains a long secret code, so anyone with it can read your planner. Use "New address" to replace it if it leaks.
- **Reminders inside the calendar:** bills and birthdays get an alert at 9:00 the day before; timed appointments and reservations 2 hours before.
- **🔔 Alerts:** choose in Settings → Alerts:
  - **In-app:** the bell menu.
  - **Browser notification:** one pop-up per day when you open the app, after you allow notifications.
  - **Email digest:** a preview of the daily email at `/settings/digest`. Nothing is sent in Phase 1.

  You can also choose how many days ahead to look: 1, 3, 7 or 14.

---

## How to run it on your Mac

You only need to do the **one-time setup** once.

### One-time setup

1. Open the **Terminal** app and go to the project folder:
   ```bash
   cd ~/Documents/ClaudePersonal/Blanmotion-app
   ```
2. Switch to the right version of Node.js. Node is the program that runs JavaScript outside a browser, and this project needs version 24. `nvm` is a tool for switching Node versions; it's already installed on your Mac.
   ```bash
   source /usr/local/opt/nvm/nvm.sh && nvm use
   ```
   (`nvm use` reads the `.nvmrc` file, which says "24".)
3. Install the project's building blocks (they go into the `node_modules` folder):
   ```bash
   npm install
   ```
4. *(Optional)* Make your own settings file. Without it the app uses sensible defaults.
   ```bash
   cp .env.example .env.local
   ```

### Every time you want to use it

```bash
npm run dev
```
Then open **http://localhost:3000** in your browser. To stop the app, press `Ctrl + C` in the Terminal.

The first time you run it, the test database is created and filled with sample data for you.

### Trying out the sign-in gate
- **Sign in with Demo Account (Allowed)** signs you in as `demo@example.com`, which is on the allowed list, so you get the full app.
- **Test Blocked Email** signs you in as `blocked@example.com`, which isn't on the list, so you see the "Access restricted" screen.
- If you go to any page while signed out (for example http://localhost:3000/planner), you're sent to `/login`.

---

## The test database

The data lives in one file: `data/dev.db` (a **SQLite** database, which is a whole database stored in a single file). Git ignores this file, so it's never uploaded.

| Command | What it does |
| --- | --- |
| `npm run db:seed` | **Resets** the database: deletes everything and fills it with fresh sample data. Dates are relative to today, so the demo always looks current. |
| `npm run places:seed -- --email you@example.com` | Adds ~150 curated real places (14 countries, every category incl. ⛷️ Ski resort) to that person's Saved Places in **Supabase**. Skips places already saved, so it's safe to run again. Add `--dry-run` to preview. |
| `npm run db:ensure` | Creates the database only if it doesn't exist yet. This runs automatically before `npm run dev`. |

Sample data: 8 habits with two weeks of history, about 40 planner items across the planner categories, 17 saved places in three regions (**Europe**: Barcelona, Spain and Lisbon, Portugal · **Asia**: Tokyo, Japan · **North America**: New York, United States), 34 weekly ideas (18 meals with full recipes), a few items already in the fridge, and 12 quotes. The restaurants come with a mix of booking methods, so the concierge shows both online time slots and the email / phone fallback. The restaurant names, phone numbers (an unused `000` range) and emails (the reserved `.example` domain) are invented for the demo; the landmarks are real public places.

---

## Checking that everything works

| Command | What it checks |
| --- | --- |
| `npm test` | Runs the **166 automated tests** (see below). |
| `npm run typecheck` | Uses TypeScript to catch mistakes such as passing text where a number is expected. |
| `npm run lint` | Checks the code for common mistakes and style issues. |
| `npm run build` | Builds the production version, the same way the cloud will in Phase 2. |

**What the tests cover**
- `tests/habits.test.ts`: completing a habit earns points; doing it twice doesn't double the points; un-ticking removes them; the perfect-day bonus; planner points; streak rules; levels; habit form validation; and that one user can't touch another user's habits. These use a throwaway in-memory database, so your real data is never affected.
- `tests/auth.test.ts`: signed-out visitors are sent to `/login`, blocked emails to `/blocked`, and allowed emails get in. Also that the email list ignores spaces and capital letters, that real mode with an empty list lets **nobody** in, and that the app never redirects you to another website. The new pages and the `.ics` download need a sign-in; only the token-checked calendar feed is reachable without one.
- `tests/calendar-sync.test.ts`: Apple / .ics calendars. Time zones, all-day and multi-day events, repeats with skipped or moved dates, the clocks changing, and cancelled events. Unsafe calendar links (and redirects to private addresses) are refused. Syncing adds, updates and removes events, keeps your ticks, and never duplicates an event from two calendars. Exports leave synced events out. Google Calendar is tested with fake Google replies: the calendar list, event conversion, token refresh, and switching several calendars on and off.
- `tests/supabase.test.ts`: runs `supabase/schema.sql` in a real Postgres (PGlite) and checks Row Level Security (one person can't see, change or create another person's rows; signed-out visitors get nothing), plus the Supabase row conversions, the Google sign-in allow-list rule, and the Google Places city / country / region parsing with its fallback.
- `tests/meals.test.ts`: Ideas (meals). The fridge list is saved per user (duplicates in any capitalisation are ignored) and survives a restart; older databases get the new table and column. Every built-in recipe is complete. Ingredient matching handles plurals and aliases and lists what's missing. "Cook with what I have" only shows recipes with at most 2 missing. "Get More Recommendations" keeps favourites, saves AI recipes in full and falls back politely. Fridge suggestions send your ingredients to the AI. Meals and grocery lists go into the planner correctly.
- `tests/redesign.test.ts`: Suggest Recipes from My Fridge works from one ingredient and never returns 0 recipes (AI off, failing or sending too few); the AI is told it doesn't need every ingredient. ❤️ Favourite Places vs ✨ Wishlist in SQLite and Supabase (including a live database without the new column). Map coordinates for every known country and seeded city. 📚 Readings and 🥾 Outdoor & Nature. Ideas → Wishlist / Planner (dates, multi-day plans, reading plans). Today's Coming up across all categories.
- `tests/insights.test.ts`: monthly habit insights only count scheduled days (from when the habit was created, up to today), perfect days, best weekday and longest streak.
- `tests/trips.test.ts`: trip validation, countdown, packing suggestions, same-trip detection, and trips + packing lists in SQLite (only for their owner). `tests/supabase.test.ts` also checks trips are private in Postgres and packing items can only go on your own trip.
- `tests/gemini.test.ts`: Gemini accepts classic and newer `AQ.` keys (with the right header for each), logs Google's raw error, and falls back to a working model.
- `tests/features.test.ts`: the earlier upgrades, plus the concierge's one-click **+ Add to Planner** (saved as "not booked yet") and the **price range and reviews** (real Google numbers, labelled AI estimates, never made-up ratings).
  - **Edit and delete.** Points earned before an edit keep their value. Deleting removes exactly the right points. You can't touch another user's items.
  - **Places around the world.** Validation (the region follows the country), booking details, Google-Maps-only links, and filtering by region, country, city, type and rating.
  - **Region → Country → City.** Counts per level; each row only lists what fits the row above; a mismatched child filter is dropped; picking a city fills in its country and region. Also the **safe migration**: an old-format database file is upgraded with all its places kept and countries filled in, and opening it again changes nothing.
  - **Place search.** Both providers, including country and region (and the city in US-style Google addresses).
  - **Concierge.** Reading dates ("this Friday", "next Friday", "3 December"), times ("9pm", "21:00"), party sizes ("for four"), a restaurant you name, a country, and cities like "New York".
  - **Availability first.** Options come with free time slots around the requested time. Times that clash with your planner are hidden. A named restaurant comes first, and suggestions top up the list. The **email / phone fallback appears only when there's no online booking**. Booked and requested reservations are saved to the planner correctly.
  - **Switching AI.** Demo, Claude, OpenAI and Gemini each pick the right client, with a key from `.env.local` or the browser. With no key, Demo AI answers and says so. All three real providers are tested with fake replies (no real calls, no keys needed): their ranking is used, a made-up or failed answer falls back to Demo AI, and errors never contain the key.
  - **Settings and alerts.** Settings are saved per user. Alerts look the right number of days ahead, and the email digest shows the right reminders.
  - **`.ics` export.** The file follows the standard format: timed and all-day events, escaping, line folding and reminders.

---

## How it's built

**Tools:** [Next.js 16](https://nextjs.org) (a React framework, using the "App Router") · TypeScript · Tailwind CSS · SQLite (through `better-sqlite3`) · `@anthropic-ai/sdk` for Claude · Vitest for tests.

```
Blanmotion-app/
├─ src/
│  ├─ proxy.ts                  The gatekeeper: runs before every page and redirects to /login or /blocked
│  ├─ app/                      The pages (each folder is one web address)
│  │  ├─ login/  blocked/       Sign-in and access-restricted screens (public)
│  │  ├─ api/auth/              Demo sign-in and sign-out endpoints
│  │  ├─ api/calendar/          export/ (.ics download) and feed/[token]/ (calendar subscription)
│  │  └─ (app)/                 Protected pages: Today, habits, planner, places, ideas, settings
│  │     ├─ layout.tsx          Top bar, navigation and the 🔔 alerts menu
│  │     ├─ actions.ts          What happens when you press a button (runs on the server)
│  │     ├─ habits/[id]/edit    planner/[id]/edit   places/[id]/edit   (edit pages)
│  │     ├─ planner/concierge-actions.ts   Find tables, switch AI, add a booking
│  │     ├─ places/actions.ts   settings/actions.ts
│  │     └─ settings/digest     Email digest preview
│  ├─ components/               Reusable UI pieces (AppShell sidebar, cards, forms, ConciergePanel, Recipes, FridgePanel…)
│  └─ lib/
│     ├─ auth/                  Who's signed in, the allowed-email list, the access rules
│     ├─ data/                  The database layer
│     │  ├─ types.ts            The "contract": every database function the app may call
│     │  ├─ sqlite.ts           Phase 1 version of that contract (local file)
│     │  ├─ index.ts            Picks which version to use
│     │  └─ defaults.ts         Starter habits, ideas and quotes
│     ├─ integrations/          Outside services, each behind its own small "contract"
│     │  ├─ llm/                LlmClient: Claude, OpenAI, Gemini (+ "demo" = no client)
│     │  ├─ places/             PlacesProvider: demo catalogue, Google Places
│     │  ├─ booking/            BookingProvider: table availability (demo now, partner APIs later)
│     │  └─ calendar/           CalendarSync: .ics feed now, Google Calendar push later
│     ├─ services/              The rules: points, streaks, concierge, alerts, shuffling…
│     ├─ geo.ts                 Regions, countries, cities + the cascading filter rules
│     ├─ recipes.ts             The recipe book, fridge chips, ingredient matching, AI recipe checks
│     ├─ cuisines.ts            Cuisine words ("sushi" → Japanese) for the concierge
│     ├─ booking.ts             Booking platforms, booking links, the request email
│     ├─ places.ts  points.ts  dates.ts  categories.ts
│     └─ app-context.ts         "Check the user and connect to the database" helper
├─ supabase/schema.sql         The cloud database: tables + Row Level Security (Phase 2)
├─ wrangler.jsonc  open-next.config.ts   Cloudflare settings
├─ scripts/seed.ts              Fills the test database
├─ tests/                       Automated tests
├─ data/dev.db                  The local database (git-ignored)
└─ .env.example                 Example settings (copy to .env.local)
```

### Database tables

| Table | One row means… |
| --- | --- |
| `habits` | A habit: name, icon, goal, points, which weekdays it's scheduled, archived or not |
| `habit_logs` | "Habit X was done on date Y" |
| `planner_items` | A calendar entry: title, category, date, times, place, notes, done or not |
| `recommendations` | A meal, book or place idea; whether it's this week's pick, whether it's a favourite |
| `points_ledger` | Points earned: how many, what for, and when. A unique key stops anything from being rewarded twice. |
| `quotes` | A quote with its author and mood (shared by everyone) |
| `saved_places` | A place you saved: name, region, country, city, category, your 1–5 rating, notes, Maps link, Google place id (Phase 2), and booking details (platform, booking link, phone, email) |
| `user_settings` | One row per person: AI provider, alert preferences, the secret calendar-feed code |
| `fridge_items` | One ingredient in your fridge list (unique per person, ignoring capitals) |
| `connected_calendars` | A Google calendar or Apple / .ics link you sync, with its colour and last sync |
| `google_tokens` | Google Calendar access saved at sign-in (Supabase mode only) |

Synced events live in `planner_items` too, marked with the calendar they came from (`external_uid`, unique per person). In Supabase, a `profiles` table (one row per signed-in person, created automatically) holds each email.

Every table except `quotes` has a `user_id` column, so each person only ever sees their own data.

### How a click flows through the app
1. You tick "Read" on the Today page. The browser sends the form to `toggleHabitAction` in `actions.ts`.
2. The action calls `getAppContext()`, which checks you're signed in **and** allowed. If not, it stops there.
3. It calls the habits service, which records the check-off, adds the points, and checks for a perfect day.
4. The service talks to the database **only through the `DataStore` contract**.
5. The page re-renders with the new numbers.

---

## Settings (`.env.local`)

| Name | Default | Meaning |
| --- | --- | --- |
| `DATA_BACKEND` | `sqlite` | `sqlite` = local file (offline) · `supabase` = Supabase Postgres (cloud) |
| `SQLITE_PATH` | `./data/dev.db` | Where the local database file lives |
| `AUTH_MODE` | `demo` | `demo` = the local test buttons · `supabase` = real Google sign-in |
| `ALLOWED_EMAILS` | `demo@example.com` | Comma-separated list of emails allowed in |
| `DEMO_ALLOWED_EMAIL` / `DEMO_BLOCKED_EMAIL` | `demo@` / `blocked@example.com` | The two demo accounts |
| `APP_TIMEZONE` | (leave empty) | Not needed: each person automatically gets their own time zone from their browser or phone ("today", greetings, calendar sync and export), and it's remembered in their settings for the calendar feed. Only a last-resort fallback, e.g. `Europe/Madrid`. |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` | empty | Optional AI keys for the concierge. Empty = Demo AI only. |
| `ANTHROPIC_MODEL` / `OPENAI_MODEL` / `GEMINI_MODEL` | see table above | Optional: which model each provider uses |
| `PLACES_PROVIDER` | `demo` | `google` = search with Google Places (needs the key below) |
| `GOOGLE_PLACES_API_KEY` | empty | A Google Cloud key with "Places API (New)" enabled |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | empty | Your Supabase project's address and public (anon) key |
| `SUPABASE_SERVICE_ROLE_KEY` | empty | **Secret.** Only used by the calendar feed (calendar apps can't sign in) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | empty | The Google OAuth client (the same one entered in Supabase). Used to renew Google Calendar access after the first hour. |

Files starting with `.env` are ignored by Git (except `.env.example`), so secrets are never committed.

---

## Phase 2: Supabase + Google sign-in + Cloudflare

Phase 2 is **built and switchable**. Two settings choose the mode, and you can go back to the offline version at any time:

| Setting | Offline (your Mac) | Cloud |
| --- | --- | --- |
| `DATA_BACKEND` | `sqlite`: the local file `data/dev.db` | `supabase`: Supabase Postgres (`src/lib/data/supabase.ts`) |
| `AUTH_MODE` | `demo`: the two test buttons | `supabase`: **Continue with Google** (`/auth/login` → Google → `/auth/callback`) |

What's included:

- **Database:** `supabase/schema.sql` creates every table (`profiles`, `habits`, `habit_logs`, `planner_items`, `places` with `region` / `country` / `city`, `fridge_items`, `connected_calendars`, `google_tokens`, `user_settings`, `recommendations`, `points_ledger`, `quotes`). **Row Level Security** is on for every table, so each person can only read and change their own rows. The tests run this file in a real Postgres (PGlite) and check that one person can't see, change or create another person's rows.
- **Google sign-in:** `@supabase/ssr` handles the session cookies, and `proxy.ts` checks the session on every page. After Google sends you back, `/auth/callback` checks `ALLOWED_EMAILS`. An email that isn't on the list is **signed out** and sent to `/login` with an **"Access restricted"** message. An empty list lets nobody in.
- **Google Calendar access:** sign-in also asks for read-only calendar access (`calendar.readonly`). Google's tokens are saved in `google_tokens`, which only you can read, and renewed with `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
- **Calendar feed:** calendar apps can't sign in, so the feed uses `SUPABASE_SERVICE_ROLE_KEY`, on the server only, and still checks the allowed list.
- **Google Places (New):** with `PLACES_PROVIDER=google` + `GOOGLE_PLACES_API_KEY`, "Find a place" searches Google Maps. City and country come from Google's structured address (with a backup that reads the address text), and the region is worked out from the country. If Google fails (wrong key, quota, offline), the curated picks show instead with a short note. Without a key, the curated picks are used.
- **Cloudflare:** built with the official OpenNext adapter (`npm run cf:build`, settings in `wrangler.jsonc`). `better-sqlite3` is only loaded when `DATA_BACKEND=sqlite`, so the cloud build never needs it. The build and a `wrangler deploy --dry-run` pass, at 1.9 MB compressed (the free plan allows 3 MB). One caveat from the adapter: running `proxy.ts` on Cloudflare is marked "experimental", so test sign-in on a preview before relying on it.

### Set-up checklist (one time)

**1. Supabase** (supabase.com → New project)
1. SQL Editor → New query → paste all of `supabase/schema.sql` → **Run**.
2. Project Settings → API: copy the **Project URL**, the **anon / publishable key** and the **service_role / secret key**.
3. Authentication → Sign In / Providers → **Google**: turn on, and paste the Google client ID and secret from step 2 below.
4. Authentication → URL Configuration:
   - **Site URL:** `http://localhost:3000` while testing (later, your Cloudflare address).
   - **Redirect URLs:** add `http://localhost:3000/auth/callback` and, later, `https://<your-app>/auth/callback`.

**2. Google Cloud** (console.cloud.google.com → create or pick a project)
1. **APIs & Services → Library**: enable **Google Calendar API** and **Places API (New)**.
2. **Google Auth Platform → Branding**: app name and support email. **Audience**: "External", status *Testing*, and add your own Gmail under **Test users**. **Data access**: add the scopes `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` and `https://www.googleapis.com/auth/calendar.readonly`.
3. **Clients → Create client → Web application**:
   - **Authorized JavaScript origins:** `http://localhost:3000` (later also `https://<your-app>`).
   - **Authorized redirect URIs:** `https://<your-project-ref>.supabase.co/auth/v1/callback`. This is Supabase's address, not the app's: Google returns to Supabase, which then returns to `/auth/callback`.
   - Copy the **Client ID** and **Client secret** into Supabase (step 1.3) and into `.env.local`.
4. **Credentials → Create credentials → API key** for Places. Restrict it to **Places API (New)**.

**3. `.env.local`** (then restart `npm run dev`)
```
DATA_BACKEND=supabase
AUTH_MODE=supabase
ALLOWED_EMAILS=you@gmail.com
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
SUPABASE_SERVICE_ROLE_KEY=<service_role key>
GOOGLE_CLIENT_ID=<client id>
GOOGLE_CLIENT_SECRET=<client secret>
PLACES_PROVIDER=google
GOOGLE_PLACES_API_KEY=<places key>
```

**4. Cloudflare** (when ready to go online)
1. `npm run cf:build` checks the cloud build. `npx wrangler login`, then `npm run cf:deploy`, publishes it to `https://daily-life-hub.<your-account>.workers.dev`.
2. In Cloudflare → Workers → daily-life-hub → Settings → **Variables and Secrets**, add every value from step 3. Use **Secret** for the keys. (`DATA_BACKEND`, `AUTH_MODE` and `PLACES_PROVIDER` are already in `wrangler.jsonc`.)
3. Add the new address to Supabase (Site URL + `…/auth/callback`) and to the Google client's JavaScript origins.
4. Optional: connect the GitHub repository in Cloudflare (Workers → Settings → Builds) so every push deploys.

> ⚠️ While the Google app is in *Testing*, Google ends calendar access after **7 days**. Sign out and in again (or publish the app) if "Sync your calendars" asks you to sign in.
>
> ⚠️ The demo sign-in is **only for local testing**: its cookie just holds an email address, so anyone could fake it. It switches off as soon as `AUTH_MODE=supabase`. Never deploy with `AUTH_MODE=demo`.

### How the other keys plug in

Each outside service sits behind a small "contract" in `src/lib/integrations/`, so turning on a real service means **adding a key**, not rewriting code:

- **AI keys:** `createLlmClient()` looks for a browser key first, then `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY`. On Cloudflare, add them as Secrets. Never put keys in a variable starting with `NEXT_PUBLIC_`: those are sent to the browser.
- **Table availability:** the `BookingProvider` contract (`booking/types.ts`). Live availability needs a partner agreement with each platform (TheFork and SevenRooms have partner APIs; Reserve with Google works through Google's booking partners), so a real adapter is added once access is granted.
- **Email digest:** the preview at `/settings/digest` could be sent daily with an email service (e.g. Resend) from a Cloudflare Cron Trigger.
- **Human-in-the-loop stays:** the app only shows options. You book on the restaurant's platform, and nothing is ever booked, paid for or emailed automatically.

More detail and a plain-English Q&A: see [`docs/WALKTHROUGH.md`](docs/WALKTHROUGH.md).

## 📱 Phone app & database updates

- **Install on your phone:** once the app is online at its own address, open it on your phone → Share → *Add to Home Screen* (iPhone) or ⋮ → *Install app* (Android). It opens full screen with the 🌿 icon, and shows a friendly page when you're offline (no personal data is stored on the phone). Settings has the same steps.
- **Update the live database:** `npm run db:schema` runs `supabase/schema.sql` against Supabase (safe to repeat). It needs `SUPABASE_DB_URL` in `.env.local` (Supabase → Connect → Session pooler, with your database password). Or paste the file into the Supabase SQL Editor and click Run, which does the same.

