# Plain-English walkthrough

This explains how Daily & Life Hub works without assuming you know web development. The second half lists questions people are likely to ask you about it, with answers you can give.

---

## 1. The big picture

Think of the app as a small **restaurant**:

| Restaurant | App | Where in the code |
| --- | --- | --- |
| The **doorman** checks your name against the guest list | The **proxy** checks you're signed in and that your email is allowed | `src/proxy.ts`, `src/lib/auth/` |
| The **dining room** is what guests see | The **pages** | `src/app/` |
| The **waiter** takes your order to the kitchen | **Server actions**: what runs when you press a button | `src/app/(app)/actions.ts` |
| The **chef** follows the recipes | **Services**: the rules for points, streaks and bonuses | `src/lib/services/` |
| The **pantry** stores the ingredients | The **database** | `src/lib/data/` |

The key idea for Phase 2: the chef never walks into the pantry directly. They hand a **standard order form** (the `DataStore` contract in `types.ts`) to whoever runs the pantry. Today the pantry is a local file (SQLite). In Phase 2 it's a cloud database (Supabase). The order form stays the same, so the chef and the waiters don't change.

---

## 2. What happens when…

### …you open the app while signed out
1. Your browser asks for `http://localhost:3000/`.
2. Before anything is shown, **`proxy.ts`** runs. It looks for a sign-in cookie (a small note the browser keeps for a website).
3. There's no cookie, so the rules in `access.ts` say "go to `/login`". The browser is redirected there.

### …you click "Sign in with Demo Account (Allowed)"
1. The button sends a form to `/api/auth/demo`.
2. That endpoint puts `demo@example.com` into the cookie and sends you to the Today page.
3. The proxy runs again. This time there's a cookie and the email is on the `ALLOWED_EMAILS` list, so you're let in.

### …you click "Test Blocked Email"
Same as above, except the email is `blocked@example.com`. It isn't on the list, so the proxy sends you to `/blocked`, the "Access restricted" screen.

### …you tick off a habit
1. The round button is a tiny form. Pressing it calls `toggleHabitAction` on the server.
2. That action **checks you're allowed again**. The doorman already checked, but the kitchen double-checks too. This is called *defence in depth*.
3. The habits service:
   - saves "Read was done today" in `habit_logs`;
   - adds the habit's points to `points_ledger`, labelled `habit:1:2026-11-28` so the same thing can never be rewarded twice;
   - checks whether **every** habit due today is done, and adds or removes the +20 perfect-day bonus.
4. The page refreshes with new totals, streaks and levels.

### …you work out a streak
`computeStreak` in `src/lib/points.ts` starts at today and walks backwards, one day at a time:
- If the habit wasn't scheduled that day, it skips the day. Weekends don't break a weekday habit.
- If it was done, it adds one to the streak.
- If it wasn't done and it's **today**, it keeps going, because you still have time.
- Otherwise it stops.

### …you shuffle weekly ideas
Each idea remembers whether it's currently shown and when it was last shown. "New suggestions" hides the current three and shows the three you've seen least recently, so you cycle through everything before anything repeats.

---

## 3. Key design decisions (and why)

| Decision | Why |
| --- | --- |
| **The database is hidden behind a "contract"** (`DataStore`) | Swapping SQLite for Supabase in Phase 2 means writing one new file. Nothing else changes. |
| **Every database function is "async"** (returns later, not immediately) | Cloud databases always work that way, so the code is ready for Phase 2 even though SQLite is instant. |
| **Every row has a `user_id`** | Several people on the allowed list each see only their own habits and plans. In Phase 2 the database itself enforces this too ("row level security"). |
| **Points are a ledger (a history), not just a number** | You can see what earned each point. Un-ticking cleanly removes exactly those points, and a unique key prevents double-counting. |
| **The access rules are one plain function** (`decideAccess`) | It's easy to read and easy to test, and it stays the same in Phase 2. |
| **Pages are built on the server** (React Server Components) | The page arrives ready to read and most buttons work even before JavaScript loads. Database code never reaches the browser. |
| **Dates are stored as text, like `2026-11-28`** | They're easy to read and sort, and they avoid time-zone surprises. They work in both SQLite and Postgres. |
| **Sample data uses dates relative to today** | The demo always looks fresh, whenever you run it. |
| **`ALLOWED_EMAILS` fails closed** | In real mode, an empty list lets **nobody** in rather than everybody. |

---

## 4. Questions people may ask you (and how to answer)

**"How does the login work?"**
> Right now it's a demo login: one button signs you in as an allowed test account, the other as a blocked one, so I can show both outcomes. A gatekeeper file (`proxy.ts`) runs before every page and sends people to the login or "access restricted" page. In Phase 2, the same gatekeeper reads a real Google sign-in from Supabase instead.

**"How do you stop strangers using it?"**
> There's an allow-list of emails in a setting called `ALLOWED_EMAILS`. Signing in with Google proves who you are, but you only get in if your email is on that list. The check happens twice: in the gatekeeper before the page loads, and again on the server before any data is read or changed. If the list is empty, nobody gets in.

**"Is the demo login secure?"**
> No, and it isn't meant to be. It only stores an email in a cookie, so it's purely for local testing. It's turned off automatically once the app switches to real Google sign-in, and the README warns never to deploy with it.

**"Where is the data stored?"**
> Locally, in a single SQLite file, `data/dev.db`, which Git ignores. In Phase 2 it moves to a Postgres database hosted by Supabase.

**"How hard is it to switch to Supabase?"**
> Not very, by design. All database access goes through one contract (`DataStore`). I'll write a Supabase version of that contract and change one setting. The pages, rules and tests don't change.

**"How are points calculated?"**
> Each habit is worth 5–25 points, each finished planner item is worth 5, and finishing every habit due today adds a 20-point bonus. Points are recorded as a history with a unique label for each reward, so nothing can be counted twice, and un-ticking something removes exactly its points.

**"What's a streak here?"**
> The number of scheduled days in a row you've done a habit. Days the habit isn't scheduled are skipped, and today doesn't break your streak until the day is over.

**"How do you know it works?"**
> There are 27 automated tests (`npm test`). They check habit points, no double-counting, the bonus, streaks, form validation, user privacy, and the sign-in rules, including running the real gatekeeper code. I also clicked through every page by hand.

**"What did the AI do, and what did you do?"**
> I set the requirements, the two-phase plan and the constraints: a beginner-friendly setup, placeholder emails, and a clean path to Supabase. The AI proposed the structure and tables, wrote the code, tests and docs, and ran checks (type-check, lint, build, tests, and clicking through the app in a browser). I reviewed it, ran it myself, and can explain how each part works, which is what this document is for.

**"Why Next.js?"**
> It lets one project hold both the pages and the server code, it's widely used, and it deploys well to cloud hosts like Cloudflare.

**"What would you add next?"**
> Repeating events (such as yearly birthdays), reminders by email or notification, a weekly summary, and editing items in place. All of these fit the current structure.

---

## 5. Glossary

- **Framework (Next.js):** a ready-made skeleton for building websites, so you don't start from scratch.
- **Server / client:** the server is the computer that builds pages and holds the data. The client is your browser.
- **Cookie:** a small note a website asks your browser to keep and send back on every visit.
- **Database / table / row:** an organised store of data, like a spreadsheet file / a sheet / a line in the sheet.
- **SQLite:** a database that lives in a single file. Great for local testing.
- **Postgres / Supabase:** a full database server / a service that hosts one for you and adds sign-in features.
- **OAuth (Google sign-in):** "Sign in with Google": Google confirms who you are, and the app never sees your password.
- **Environment variable (`.env.local`):** a setting kept outside the code, such as the allowed emails, so secrets never get committed.
- **Proxy (formerly "middleware"):** code that runs before every page to decide whether to let the visitor through.
- **Server action:** a function that runs on the server when you submit a form or press a button.
- **Seed:** filling a database with starting data.
- **Test:** a small program that checks another part of the program behaves correctly.
