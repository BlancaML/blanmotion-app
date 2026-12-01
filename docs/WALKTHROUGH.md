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

### …you filter Saved Places by Region → Country → City
1. The page asks the database for one small summary: how many places you have in each city, with that city's country and region (`listPlaceLocations`).
2. `buildLocationFilters` (in `src/lib/geo.ts`) turns that into the three rows of chips with counts. It also tidies what you picked: a country that isn't in the chosen region is dropped, and a city on its own fills in its country and region.
3. Each chip is just a link, such as `/places?region=Europe`. Clicking a region clears the country and city, so you see everything in Europe.

### …an older database gets the new fields
When the app opens `data/dev.db`, `migrate()` in `src/lib/data/sqlite.ts` checks which columns exist and **adds** any that are missing (`region`, `country` and the booking fields). It never deletes anything. Then `backfillPlaceLocations` fills in the country and region for places whose city it recognises (Barcelona → Spain / Europe). All of this runs as one "transaction": either it all happens or none of it does.

### …you ask the AI concierge for a dinner
1. In the concierge card you pick an AI in the switcher: Demo AI, Claude, OpenAI or Gemini. A green dot means it's ready to use. You type "2 people in Barcelona this Friday at 21:00" and press **Find table**.
2. `askConciergeAction` checks you're allowed in and works out which AI to use (`resolveConciergeEngine`): the one you picked, plus its key from `.env.local` or your browser.
3. `findReservationOptions` (in `src/lib/services/concierge.ts`) does the thinking:
   - It reads the request: city = Barcelona, date = this Friday, time = 21:00, people = 2. It also spots a restaurant you named ("…at Brasa del Born", "Book Circolo Popolare").
   - It picks **5 options**: a restaurant you named first, then **your saved restaurants** there (higher ★ first, wishes like "seafood" get a boost), then new places from Gemini and Google (best-rated first) for any city.
   - If a real AI is selected and has a key, the AI ranks your saved restaurants instead. The app checks its answer (only your restaurants, a real date and time) and falls back to Demo AI if anything is off.
   - For each option, the **booking provider** says which times are free around 21:00. Times that clash with your planner are hidden.
4. You see each option with its **booking badge** (TheFork, Reserve with Google, SevenRooms, or Phone / Email only) and clickable **time slots**.
5. You click a time and press **"1 · Book 21:00 on TheFork ↗"**. Its page opens in a new tab and *you* book there.
6. Back in the app, **"2 · Mark as Booked → Add to Planner"** runs `confirmReservationAction`, which adds "Dinner at …" marked "✅ Booked via TheFork".
7. Only for places with **no online booking**, a collapsible **email / phone** box offers a pre-filled email (Copy, or Open in Email App, where *you* press send) and the phone number.

### …your calendar app reads the feed
1. Settings → Calendar → **Create my feed address** makes a long random secret and saves it in `user_settings`.
2. Apple Calendar asks for `/api/calendar/feed/<secret>` every hour. It has no sign-in cookie, so the gatekeeper lets this one address through, and the route checks the secret itself.
3. It finds whose secret it is, checks that email is still on the allowed list, and returns your planner as an `.ics` file (built by `buildIcs` in `src/lib/integrations/calendar/ics.ts`).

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
| **Outside services sit behind small contracts** (`LlmClient`, `PlacesProvider`, `BookingProvider`, `CalendarSync`) | Each works offline in a "demo" version today. Adding a real key switches to the real service without touching pages or rules. |
| **The app finds tables; a person books** (human-in-the-loop) | An AI can misunderstand, and a booking is a real promise to a restaurant. So the app only shows options and free times. You book on the restaurant's own platform, and nothing is saved until you press "Mark as Booked". |
| **Availability first, email only as a fallback** | Most restaurants book online, and a time you can click beats an email that needs a reply. The email / phone box only appears when a place has no online booking. |
| **Places store region + country + city** | It's ready for travel anywhere. The three filter rows stay short (only what fits the row above), and the region follows the country automatically so it can't get out of sync. |
| **Database upgrades only add, never delete** | An older `data/dev.db` keeps every place. It just gains the new columns and has countries filled in. The same idea applies to Supabase in Phase 2. |
| **The AI's answer is checked, with a fallback** | The AI may only pick from *your* saved restaurants, and its date and time must be valid. It never invents free times: those come from the booking provider. If anything is off or the provider is down, Demo AI takes over and the screen says so. |
| **The calendar check runs locally** | Your planner is never sent to an AI provider. Only your request and your restaurant list are. |
| **The calendar feed uses a secret address** | Calendar apps can't sign in, so the address itself is the key. It's long and random, it can be replaced, and it stops working if your email leaves the allowed list. |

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
> There are 166 automated tests (`npm test`).
> - **Habits and sign-in:** habit points, no double-counting, the bonus, streaks, form validation, user privacy, and the sign-in rules (including running the real gatekeeper code).
> - **Editing and deleting**, the **Region → Country → City filters**, and the **safe database upgrade** (an old database file keeps all its places).
> - **The concierge:** how it reads dates, times and restaurant names; free time slots and the planner clash check; that the email fallback appears **only** without online booking; switching between Demo AI, Claude, OpenAI and Gemini; and what happens if the AI gives a bad answer.
> - **Calendar file format.**
>
> The AI providers are tested with fake replies, so the tests need no keys and cost nothing. I also clicked through the new features in a browser.

**"What did the AI do, and what did you do?"**
> I set the requirements, the two-phase plan and the constraints: a beginner-friendly setup, placeholder emails, and a clean path to Supabase. The AI proposed the structure and tables, wrote the code, tests and docs, and ran checks (type-check, lint, build, tests, and clicking through the app in a browser). I reviewed it, ran it myself, and can explain how each part works, which is what this document is for.

**"Does the AI book restaurants for you?"**
> No, on purpose. It finds 5 restaurants (my own saved favourites first, then well-rated new ones from Google), suggests times to try, and hides times that clash with my calendar. I click a time, book it myself on TheFork or Google, and then press "Mark as Booked" to put it in my planner. If a place has no online booking, it prepares an email I can send myself. That's the human-in-the-loop design: the app does the searching, I make the commitment.

**"Which AI does it use? Do you need to pay?"**
> By default, a built-in "Demo AI" made of plain rules: free, no key, nothing leaves my computer. A switcher right in the concierge card lets me pick Claude, OpenAI or Gemini, and a green dot shows which ones have a key. All three sit behind the same small interface, so the reservation logic doesn't care which one is used.

**"What if the AI gets it wrong or is down?"**
> The app checks every AI answer. It must name one of my saved restaurants and give a real date and time. If not, or if the provider fails, it falls back to Demo AI and tells me on screen. And nothing happens without my confirmation anyway.

**"Where do the API keys live? Are they safe?"**
> In `.env.local`, which Git never uploads, or optionally only in my own browser. The server never stores browser keys, and error messages never repeat a key (a test checks this). In Phase 2 they go into Cloudflare's encrypted secrets.

**"How does the calendar sync work?"**
> I can download an `.ics` file, the standard calendar format, or subscribe to a private feed address that Apple or Google Calendar checks every hour. The address contains a long random secret, and I can replace it any time.

**"Are the free table times real?"**
> Not yet. In Phase 1 they come from a demo availability provider, which gives believable, repeatable times so the whole flow can be tried without accounts. Live availability needs partner access to each platform (for example TheFork's or SevenRooms' partner APIs). Because availability sits behind its own small contract, a real provider can be plugged in later without changing the pages.

**"How do the Region → Country → City filters work?"**
> Each place stores all three. The page shows three linked rows of chips with counts, and each row only lists what fits the row above it. Picking Europe shows everything in Europe; picking Japan selects Asia too. When I added this, existing places were filled in automatically from their city, without losing anything.

**"How does 'What's in my fridge' work?"**
> I tap the ingredients I have (or type others). They're saved in a `fridge_items` table, so they're still there tomorrow. Every recipe card then shows "✓ 4/5 ingredients on hand · missing butter", and "Cook with what I have" lists recipes I can make with at most two things missing. "Suggest Recipes from My Fridge" sends just that ingredient list to the AI for tailored recipes. If there's no AI key, the built-in recipe book answers instead.

**"Where do the price and review numbers come from?"**
> Price ranges come from my saved places or a curated guide. Review ratings are only shown when they're real (from Google Places, in Phase 2) or clearly labelled as an AI's estimate. Otherwise the card links to the reviews on Google Maps. The app never invents a rating.

**"How do multiple calendars sync without duplicates?"**
> Each Google calendar or Apple link is one row in `connected_calendars`. A sync downloads its events for the next six months and stores them in the planner, marked with an ID made from the event's own calendar ID ("UID") plus its start time. That ID is unique per person, so the same event from Google and from Apple (or a second sync) is only stored once. Events that disappear from the calendar are removed, and my ✓ ticks are kept.

**"How does Google sign-in work, and who can get in?"**
> Supabase handles "Continue with Google". When Google sends me back, the app checks my email against `ALLOWED_EMAILS`. Anyone else is signed out straight away and sees "Access restricted". The database itself also has Row Level Security, so even a bug in the app couldn't show one person another person's rows, and an automated test proves it.

**"Why Next.js?"**
> It lets one project hold both the pages and the server code, it's widely used, and it deploys well to cloud hosts like Cloudflare.

**"What would you add next?"**
> Repeating events (such as yearly birthdays), actually sending the email digest, a weekly summary, and two-way Google Calendar sync. All of these fit the current structure.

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
- **API key:** a secret password that lets an app use a paid online service (such as Claude or Google Places).
- **LLM:** "large language model", the kind of AI behind Claude, ChatGPT and Gemini.
- **Human-in-the-loop:** the AI proposes, and a person approves before anything happens.
- **.ics / iCalendar:** the standard file format every calendar app understands.
- **Adapter:** a small piece of code that translates between the app's contract and one specific outside service.
- **Migration:** a safe, automatic change to the shape of a database (for example adding a column) that keeps the existing data.
- **Availability / time slot:** a time when a restaurant still has a free table for your group.
- **`mailto:` link:** a link that opens your own email app with the recipient, subject and text already filled in. You still press send.
