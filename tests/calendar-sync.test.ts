// "Sync your calendars": reading Apple / .ics calendars, Google Calendar (with fake replies),
// and keeping the planner in step without duplicates. No network.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SqliteStore } from "@/lib/data/sqlite";
import { getCalendarSync } from "@/lib/integrations/calendar";
import { GoogleCalendarClient, getGoogleAccess, googleEventsToPlanner } from "@/lib/integrations/calendar/google";
import { fetchIcs, normaliseCalendarUrl, parseIcsEvents } from "@/lib/integrations/calendar/ics-import";
import { addIcsCalendar, listGoogleCalendars, setGoogleCalendar, syncAllCalendars } from "@/lib/services/calendar-sync";

const USER = "test@example.com";
const TODAY = "2026-11-25";
const TZ = "Europe/Madrid";
const RANGE = { from: "2026-11-01", to: "2027-01-31" };

let store: SqliteStore;
beforeEach(() => {
  store = new SqliteStore(":memory:");
});
afterEach(() => store.close());

const ICS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "PRODID:-//Apple Inc.//macOS//EN",
  "BEGIN:VEVENT",
  "UID:dentist-1",
  "SUMMARY:Dentist\\, check-up",
  "DTSTART:20261130T090000Z",
  "DTEND:20261130T100000Z",
  "LOCATION:Smile Clinic",
  "DESCRIPTION:Bring the insurance card.\\nArrive 10 min early",
  "  please.", // a folded line: the first space is removed, the second is kept
  "BEGIN:VALARM",
  "TRIGGER:-PT1H",
  "SUMMARY:ignore me",
  "END:VALARM",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:ny-call",
  "SUMMARY:Call with New York",
  "DTSTART;TZID=America/New_York:20261202T090000",
  "DURATION:PT45M",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:trip-1",
  "SUMMARY:Lisbon trip",
  "DTSTART;VALUE=DATE:20261217",
  "DTEND;VALUE=DATE:20261220",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:yoga",
  "SUMMARY:Yoga",
  "DTSTART;TZID=Europe/Madrid:20261102T183000",
  "DTEND;TZID=Europe/Madrid:20261102T193000",
  "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=6",
  "EXDATE;TZID=Europe/Madrid:20261104T183000",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:yoga",
  "RECURRENCE-ID;TZID=Europe/Madrid:20261109T183000",
  "SUMMARY:Yoga (moved)",
  "DTSTART;TZID=Europe/Madrid:20261110T190000",
  "DTEND;TZID=Europe/Madrid:20261110T200000",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:mum-bday",
  "SUMMARY:Mum's birthday",
  "DTSTART;VALUE=DATE:19600105",
  "RRULE:FREQ=YEARLY",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:cancelled",
  "SUMMARY:Cancelled thing",
  "STATUS:CANCELLED",
  "DTSTART:20261201T100000Z",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:old",
  "SUMMARY:Long ago",
  "DTSTART:20200101T100000Z",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("reading Apple / .ics calendars", () => {
  const events = parseIcsEvents(ICS, RANGE, TZ);
  const titled = (t: string) => events.filter((e) => e.title === t);

  it("converts times to your time zone and reads text, places and notes", () => {
    expect(titled("Dentist, check-up")).toEqual([
      {
        uid: "dentist-1|2026-11-30T10:00",
        title: "Dentist, check-up",
        category: "medical",
        date: "2026-11-30",
        startTime: "10:00", // 09:00 UTC = 10:00 in Madrid
        endTime: "11:00",
        location: "Smile Clinic",
        notes: "Bring the insurance card.\nArrive 10 min early please.",
      },
    ]);
    // 09:00 in New York = 15:00 in Madrid; DURATION gives the end.
    expect(titled("Call with New York")[0]).toMatchObject({ date: "2026-12-02", startTime: "15:00", endTime: "15:45" });
  });

  it("spreads multi-day all-day events over each day", () => {
    expect(events.filter((e) => e.title.startsWith("Lisbon trip")).map((e) => [e.date, e.title, e.category])).toEqual([
      ["2026-12-17", "Lisbon trip (day 1/3)", "trip"],
      ["2026-12-18", "Lisbon trip (day 2/3)", "trip"],
      ["2026-12-19", "Lisbon trip (day 3/3)", "trip"],
    ]);
  });

  it("repeats events, skipping EXDATEs and using moved occurrences", () => {
    const yoga = events.filter((e) => e.title.startsWith("Yoga")).map((e) => `${e.date} ${e.startTime} ${e.title}`);
    expect(yoga).toEqual([
      "2026-11-02 18:30 Yoga",
      // 4 Nov skipped (EXDATE); 9 Nov moved to the 10th
      "2026-11-10 19:00 Yoga (moved)",
      "2026-11-11 18:30 Yoga",
      "2026-11-16 18:30 Yoga",
      "2026-11-18 18:30 Yoga",
    ]);
    expect(titled("Mum's birthday").map((e) => [e.date, e.category])).toEqual([["2027-01-05", "birthday"]]);
  });

  it("keeps the same local time across daylight-saving changes", () => {
    const weekly = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:standup",
      "SUMMARY:Standup",
      "DTSTART;TZID=Europe/Madrid:20261019T100000",
      "RRULE:FREQ=WEEKLY;COUNT=3",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");
    // Clocks go back on 25 Oct 2026; the meeting stays at 10:00.
    expect(parseIcsEvents(weekly, { from: "2026-10-01", to: "2026-11-30" }, TZ).map((e) => `${e.date} ${e.startTime}`)).toEqual([
      "2026-10-19 10:00",
      "2026-10-26 10:00",
      "2026-11-02 10:00",
    ]);
  });

  it("skips cancelled and out-of-range events", () => {
    expect(titled("Cancelled thing")).toEqual([]);
    expect(titled("Long ago")).toEqual([]);
  });
});

describe("calendar links are checked before the server fetches them", () => {
  it("turns webcal:// into https:// and refuses unsafe links", () => {
    expect(normaliseCalendarUrl("webcal://p52-caldav.icloud.com/published/2/abc")).toEqual({ ok: true, url: "https://p52-caldav.icloud.com/published/2/abc" });
    for (const bad of ["http://example.com/cal.ics", "https://localhost/cal.ics", "https://192.168.1.10/x.ics", "https://10.0.0.1/x", "https://user:pw@example.com/x", "ftp://x", "not a link", ""]) {
      expect(normaliseCalendarUrl(bad).ok).toBe(false);
    }
  });

  it("checks redirects too, and explains failures", async () => {
    const redirectToPrivate = (async () => new Response(null, { status: 302, headers: { location: "https://127.0.0.1/secret" } })) as unknown as typeof fetch;
    await expect(fetchIcs("https://example.com/cal.ics", redirectToPrivate)).rejects.toThrow("private network");
    const missing = (async () => new Response("nope", { status: 404 })) as unknown as typeof fetch;
    await expect(fetchIcs("https://example.com/cal.ics", missing)).rejects.toThrow("no longer works");
    const html = (async () => new Response("<html>login</html>")) as unknown as typeof fetch;
    await expect(fetchIcs("https://example.com/cal.ics", html)).rejects.toThrow("isn't a calendar");
  });
});

describe("syncing into the planner", () => {
  const icsFetch = (text: string) => (async () => new Response(text, { headers: { "content-type": "text/calendar" } })) as unknown as typeof fetch;
  const deps = (fetchImpl: typeof fetch) => ({ today: TODAY, fetch: fetchImpl, timeZone: TZ, now: new Date("2026-11-25T10:00:00Z") });

  it("adds an Apple calendar, then keeps it in step (updates, removals, your ticks kept)", async () => {
    const added = await addIcsCalendar(store, USER, { label: "Family (iCloud)", url: "webcal://p01-caldav.icloud.com/published/2/xyz" }, deps(icsFetch(ICS)));
    expect(added).toMatchObject({ ok: true, added: 11 });
    const [cal] = await store.listCalendars(USER);
    expect(cal).toMatchObject({ kind: "ics", label: "Family (iCloud)", externalId: "https://p01-caldav.icloud.com/published/2/xyz", lastError: null });

    const dentist = (await store.listPlannerItems(USER, { from: "2026-11-30", to: "2026-11-30" }))[0];
    expect(dentist).toMatchObject({ title: "Dentist, check-up", external: { calendarId: cal.id, label: "Family (iCloud)" } });
    await store.setPlannerItemDone(USER, dentist.id, true);

    // The dentist moves title, the NY call disappears.
    const changed = ICS.replace("SUMMARY:Dentist\\, check-up", "SUMMARY:Dentist (moved room)").replace(/BEGIN:VEVENT\r\nUID:ny-call[\s\S]*?END:VEVENT\r\n/, "");
    const [result] = await syncAllCalendars(store, USER, deps(icsFetch(changed)));
    expect(result).toMatchObject({ ok: true, added: 0, removed: 1 });
    const again = (await store.listPlannerItems(USER, { from: "2026-11-30", to: "2026-11-30" }))[0];
    expect(again).toMatchObject({ id: dentist.id, title: "Dentist (moved room)", done: true });
  });

  it("never imports the same event twice, even from two calendars", async () => {
    await addIcsCalendar(store, USER, { label: "iCloud", url: "https://a.example.com/one.ics" }, deps(icsFetch(ICS)));
    const second = await addIcsCalendar(store, USER, { label: "Copy", url: "https://b.example.com/two.ics" }, deps(icsFetch(ICS)));
    expect(second).toMatchObject({ ok: true, added: 0 });
    expect(second.message).toContain("11 already in your planner");
    expect((await store.listPlannerItems(USER)).length).toBe(11);
    expect((await addIcsCalendar(store, USER, { label: "Again", url: "https://a.example.com/one.ics" }, deps(icsFetch(ICS)))).message).toBe("That calendar is already connected.");
  });

  it("doesn't save a calendar whose link doesn't work", async () => {
    const result = await addIcsCalendar(store, USER, { label: "Broken", url: "https://example.com/x.ics" }, deps((async () => new Response("", { status: 403 })) as unknown as typeof fetch));
    expect(result).toMatchObject({ ok: false });
    expect(result.message).toContain("private");
    expect(await store.listCalendars(USER)).toEqual([]);
  });

  it("removing a calendar removes its events; exports never include synced events", async () => {
    await store.insertPlannerItem(USER, { title: "My own plan", category: "personal", date: "2026-11-30", startTime: null, endTime: null, location: null, notes: null });
    await addIcsCalendar(store, USER, { label: "iCloud", url: "https://a.example.com/one.ics" }, deps(icsFetch(ICS)));
    const feed = await getCalendarSync().buildFeed(store, USER, TODAY);
    expect(feed).toContain("SUMMARY:My own plan");
    expect(feed).not.toContain("Dentist");
    expect((await store.listPlannerItems(USER, { includeExternal: false })).map((i) => i.title)).toEqual(["My own plan"]);

    const [cal] = await store.listCalendars(USER);
    await store.deleteCalendar(USER, cal.id);
    expect((await store.listPlannerItems(USER)).map((i) => i.title)).toEqual(["My own plan"]);
  });
});

describe("Google Calendar (fake Google replies)", () => {
  const googleFetch = (handlers: Record<string, unknown>, seen: { url: string; auth: string | null }[] = []) =>
    (async (url: string, init?: RequestInit) => {
      seen.push({ url, auth: new Headers(init?.headers).get("authorization") });
      const key = Object.keys(handlers).find((k) => url.includes(k));
      return key ? Response.json(handlers[key]) : new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;

  it("lists every calendar (primary first, hidden ones left out) with the access token", async () => {
    const seen: { url: string; auth: string | null }[] = [];
    const fetchImpl = googleFetch(
      {
        calendarList: {
          items: [
            { id: "work@group.calendar.google.com", summary: "Work", backgroundColor: "#0b8043" },
            { id: "me@gmail.com", summary: "me@gmail.com", summaryOverride: "Personal", backgroundColor: "#4285f4", primary: true },
            { id: "hidden", summary: "Hidden", hidden: true },
            { id: "addressbook#contacts@group.v.calendar.google.com", summary: "Birthdays", backgroundColor: "#f6bf26" },
          ],
        },
      },
      seen,
    );
    const calendars = await new GoogleCalendarClient({ accessToken: "ya29.test", fetch: fetchImpl }).listCalendars();
    expect(calendars.map((c) => c.summary)).toEqual(["Personal", "Birthdays", "Work"]);
    expect(seen[0].url).toContain("https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader");
    expect(seen[0].auth).toBe("Bearer ya29.test");
  });

  it("explains an expired sign-in without technical details", async () => {
    const expired = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
    await expect(new GoogleCalendarClient({ accessToken: "x", fetch: expired }).listCalendars()).rejects.toThrow("Your Google sign-in has expired");
  });

  it("turns Google events into planner events (all-day, time zones, birthdays, cancellations)", () => {
    const events = googleEventsToPlanner(
      [
        { iCalUID: "a@google.com", summary: "Team sync", start: { dateTime: "2026-12-01T09:00:00-05:00" }, end: { dateTime: "2026-12-01T09:30:00-05:00" } },
        { iCalUID: "b@google.com", summary: "Ana", eventType: "birthday", start: { date: "2026-12-03" }, end: { date: "2026-12-04" } },
        { iCalUID: "c@google.com", summary: "Gone", status: "cancelled", start: { date: "2026-12-05" } },
        { iCalUID: "d@google.com", summary: "Lunch", description: "<b>Bring</b> notes", start: { dateTime: "2026-12-02T13:00:00+01:00" } },
      ],
      RANGE,
      TZ,
    );
    expect(events).toEqual([
      expect.objectContaining({ uid: "a@google.com|2026-12-01T15:00", title: "Team sync", startTime: "15:00", endTime: "15:30" }),
      expect.objectContaining({ title: "Lunch", startTime: "13:00", notes: "Bring notes" }),
      expect.objectContaining({ uid: "b@google.com|2026-12-03", title: "Ana", category: "birthday", startTime: null }),
    ]);
  });

  it("refreshes an expired access token with the saved refresh token", async () => {
    const now = new Date("2026-11-25T10:00:00Z");
    expect(await getGoogleAccess(store, USER, { now })).toEqual({ status: "not_connected" });

    await store.saveGoogleTokens(USER, { accessToken: "old", refreshToken: "refresh-1", expiresAt: "2026-11-25T09:00:00Z" });
    expect(await getGoogleAccess(store, USER, { now, env: {} })).toEqual({ status: "expired" }); // no client secret configured

    let body = "";
    const tokenFetch = (async (_u: string, init: RequestInit) => {
      body = String(init.body);
      return Response.json({ access_token: "fresh", expires_in: 3600 });
    }) as unknown as typeof fetch;
    const env = { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" };
    expect(await getGoogleAccess(store, USER, { now, env, fetch: tokenFetch })).toEqual({ status: "connected", accessToken: "fresh" });
    expect(body).toContain("grant_type=refresh_token");
    // The new token is saved and the refresh token kept.
    expect(await store.getGoogleTokens(USER)).toEqual({ accessToken: "fresh", refreshToken: "refresh-1", expiresAt: "2026-11-25T11:00:00.000Z" });
  });

  it("toggling Google calendars syncs several of them, without duplicates from Apple", async () => {
    await store.saveGoogleTokens(USER, { accessToken: "ya29.ok", refreshToken: null, expiresAt: "2099-01-01T00:00:00Z" });
    const fetchImpl = googleFetch({
      calendarList: { items: [{ id: "primary@gmail.com", summary: "Personal", primary: true, backgroundColor: "#4285f4" }, { id: "work@x", summary: "Work", backgroundColor: "#0b8043" }] },
      "/calendars/primary%40gmail.com/events": {
        items: [{ iCalUID: "dentist-1", summary: "Dentist, check-up", start: { dateTime: "2026-11-30T09:00:00Z" }, end: { dateTime: "2026-11-30T10:00:00Z" } }],
      },
      "/calendars/work%40x/events": { items: [{ iCalUID: "w1", summary: "Quarterly review", start: { dateTime: "2026-12-03T10:00:00+01:00" } }] },
    });
    const deps = { today: TODAY, fetch: fetchImpl, timeZone: TZ };

    const listed = await listGoogleCalendars(store, USER, deps);
    expect(listed.ok && listed.calendars.map((c) => [c.summary, c.enabled])).toEqual([["Personal", false], ["Work", false]]);

    // Apple already has the dentist (same UID): Google's copy is skipped.
    await addIcsCalendar(store, USER, { label: "iCloud", url: "https://a.example.com/one.ics" }, { ...deps, fetch: (async () => new Response(ICS)) as unknown as typeof fetch });
    const personal = await setGoogleCalendar(store, USER, { id: "primary@gmail.com", summary: "Personal", color: "#4285f4", primary: true }, true, deps);
    expect(personal).toMatchObject({ ok: true, added: 0 });
    const work = await setGoogleCalendar(store, USER, { id: "work@x", summary: "Work", color: "#0b8043", primary: false }, true, deps);
    expect(work).toMatchObject({ ok: true, added: 1 });
    expect((await store.listPlannerItems(USER, { from: "2026-12-03", to: "2026-12-03" }))[0]).toMatchObject({ title: "Quarterly review", external: { label: "Work", color: "#0b8043" } });

    const relisted = await listGoogleCalendars(store, USER, deps);
    expect(relisted.ok && relisted.calendars.map((c) => c.enabled)).toEqual([true, true]);

    // Turning Work off removes its events.
    await setGoogleCalendar(store, USER, { id: "work@x", summary: "Work", color: "#0b8043", primary: false }, false, deps);
    expect(await store.listPlannerItems(USER, { from: "2026-12-03", to: "2026-12-03" })).toEqual([]);
  });

  it("without Google access, asks you to sign in", async () => {
    const result = await listGoogleCalendars(store, USER, { today: TODAY });
    expect(result).toEqual({ ok: false, needsSignIn: true, message: "Sign in with Google to sync Google calendars." });
  });
});
