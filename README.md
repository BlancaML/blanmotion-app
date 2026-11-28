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
| **Today** | `/` | See which habits are due, today's schedule, upcoming birthdays and bills, a quote for the day (you can pick a mood), your points, streaks, level and rewards. |
| **Habits** | `/habits` | Check off habits, see the last 7 days and your streaks, add your own habits, archive old ones, and see your recent points. |
| **Planner** | `/planner` | A month calendar plus a 30-day agenda across 12 categories (Working Hours, Birthdays, Bills, Medical, Trips…). You can filter by category, add items, tick them off and delete them. |
| **Weekly ideas** | `/recommendations` | Meal, book and place suggestions for the week. You can save favourites, shuffle for new ideas, and turn a place into a Saturday plan with one click. |

### Points, streaks and rewards
- Completing a habit earns its points (5–25). Un-ticking it takes them back.
- Finishing a planner item earns **5 points**.
- Finishing **every habit due today** earns a **+20 "perfect day" bonus**.
- A **streak** counts how many scheduled days in a row you've done a habit. Days the habit isn't scheduled (for example, weekends for "Working Hours") don't break it.
- Lifetime points move you up through levels (🌱 Seedling → 🌿 Sprout → 🌸 Bloom → 🌳 Tree → 🌲 Forest) and unlock little rewards (☕ coffee, 🎬 movie night…).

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
| `npm run db:ensure` | Creates the database only if it doesn't exist yet. This runs automatically before `npm run dev`. |

Sample data: 8 habits with two weeks of history, about 40 planner items across all 12 categories, 24 weekly ideas, and 12 quotes.

---

## Checking that everything works

| Command | What it checks |
| --- | --- |
| `npm test` | Runs the **27 automated tests** (see below). |
| `npm run typecheck` | Uses TypeScript to catch mistakes such as passing text where a number is expected. |
| `npm run lint` | Checks the code for common mistakes and style issues. |
| `npm run build` | Builds the production version, the same way the cloud will in Phase 2. |

**What the tests cover**
- `tests/habits.test.ts`: completing a habit earns points; doing it twice doesn't double the points; un-ticking removes them; the perfect-day bonus; planner points; streak rules; levels; habit form validation; and that one user can't touch another user's habits. These use a throwaway in-memory database, so your real data is never affected.
- `tests/auth.test.ts`: signed-out visitors are sent to `/login`, blocked emails to `/blocked`, and allowed emails get in. Also that the email list ignores spaces and capital letters, that real mode with an empty list lets **nobody** in, and that the app never redirects you to another website.

---

## How it's built

**Tools:** [Next.js 16](https://nextjs.org) (a React framework, using the "App Router") · TypeScript · Tailwind CSS · SQLite (through `better-sqlite3`) · Vitest for tests.

```
Blanmotion-app/
├─ src/
│  ├─ proxy.ts                  The gatekeeper: runs before every page and redirects to /login or /blocked
│  ├─ app/                      The pages (each folder is one web address)
│  │  ├─ login/  blocked/       Sign-in and access-restricted screens (public)
│  │  ├─ api/auth/              Demo sign-in and sign-out endpoints
│  │  └─ (app)/                 Protected pages: Today, habits, planner, recommendations
│  │     ├─ layout.tsx          Top bar and navigation shared by those pages
│  │     └─ actions.ts          What happens when you press a button (runs on the server)
│  ├─ components/               Reusable UI pieces (cards, buttons, forms)
│  └─ lib/
│     ├─ auth/                  Who's signed in, the allowed-email list, the access rules
│     ├─ data/                  The database layer
│     │  ├─ types.ts            The "contract": every database function the app may call
│     │  ├─ sqlite.ts           Phase 1 version of that contract (local file)
│     │  ├─ index.ts            Picks which version to use
│     │  └─ defaults.ts         Starter habits, ideas and quotes
│     ├─ services/              The rules: points, streaks, bonuses, shuffling…
│     ├─ points.ts  dates.ts  categories.ts
│     └─ app-context.ts         "Check the user and connect to the database" helper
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
| `DATA_BACKEND` | `sqlite` | Which database to use (`supabase` in Phase 2) |
| `SQLITE_PATH` | `./data/dev.db` | Where the local database file lives |
| `AUTH_MODE` | `demo` | `demo` = the test buttons; `supabase` = real Google sign-in (Phase 2) |
| `ALLOWED_EMAILS` | `demo@example.com` | Comma-separated list of emails allowed in |
| `DEMO_ALLOWED_EMAIL` / `DEMO_BLOCKED_EMAIL` | `demo@` / `blocked@example.com` | The two demo accounts |
| `APP_TIMEZONE` | your computer's | The time zone used to work out "today", e.g. `Europe/Madrid` |

Files starting with `.env` are ignored by Git (except `.env.example`), so secrets are never committed.

---

## Phase 2: Supabase + Google sign-in + Cloudflare (preview)

Phase 1 was built so that Phase 2 only **swaps two pieces**. The pages, rules and tests stay the same.

| Piece | Phase 1 (now) | Phase 2 |
| --- | --- | --- |
| **Database** | `SqliteStore` in `src/lib/data/sqlite.ts` | A new `SupabaseStore` that fulfils the same `DataStore` contract, using the same six tables in Supabase Postgres |
| **Who's signed in** | Email in a demo cookie (`src/lib/auth/session.ts`) | The Supabase session from Google sign-in |
| **Gatekeeper** | `proxy.ts` reads the demo cookie | `proxy.ts` reads the Supabase session. The rules in `access.ts` don't change. |
| **Allowed emails** | `ALLOWED_EMAILS` | The same `ALLOWED_EMAILS`, set in Cloudflare's settings |
| **Hosting** | Your Mac (`localhost:3000`) | Cloudflare, deployed automatically from GitHub |

Planned steps, which we'll go through together one at a time:
1. Push this repository to GitHub (`BlancaML`).
2. Create a Supabase project, create the tables, and turn on "row level security" so the database itself enforces "you only see your own rows".
3. Set up a Google sign-in client (in Google Cloud), connect it to Supabase, and add a `/auth/callback` page.
4. Write `SupabaseStore` and switch `DATA_BACKEND` and `AUTH_MODE` to `supabase`.
5. Connect the GitHub repository to Cloudflare, add the settings (`ALLOWED_EMAILS`, Supabase keys and so on), and deploy.

> ⚠️ The demo sign-in is **only for local testing**: the cookie just holds an email address, so anyone could fake it. It switches off as soon as `AUTH_MODE` is set to `supabase`. Never deploy with `AUTH_MODE=demo`.

More detail and a plain-English Q&A: see [`docs/WALKTHROUGH.md`](docs/WALKTHROUGH.md).
