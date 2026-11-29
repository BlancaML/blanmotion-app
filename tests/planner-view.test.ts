// Planner category pills: jump to the next event, or stay on today with an empty state.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SqliteStore } from "@/lib/data/sqlite";
import { categoryPillHref, plannerFocus } from "@/lib/planner-view";
import { nextEventDate } from "@/lib/services/planner";

const TODAY = "2026-11-29";
const USER = "test@example.com";

describe("plannerFocus", () => {
  it("a category pill jumps to that category's next event (month, year and selected day)", () => {
    expect(plannerFocus({ today: TODAY, category: "dinner", dateParam: undefined, monthParam: undefined, nextEventDate: "2027-02-14" })).toEqual({
      selected: "2027-02-14",
      year: 2027,
      month: 2,
      jumped: true,
    });
    expect(plannerFocus({ today: TODAY, category: "bills", dateParam: undefined, monthParam: undefined, nextEventDate: TODAY })).toMatchObject({
      selected: TODAY,
      year: 2026,
      month: 11,
    });
  });

  it("with no upcoming event in the category, stays on today", () => {
    expect(plannerFocus({ today: TODAY, category: "trip", dateParam: undefined, monthParam: undefined, nextEventDate: null })).toEqual({
      selected: TODAY,
      year: 2026,
      month: 11,
      jumped: false,
    });
  });

  it("All (no category) shows today", () => {
    expect(plannerFocus({ today: TODAY, category: undefined, dateParam: undefined, monthParam: undefined, nextEventDate: null })).toMatchObject({
      selected: TODAY,
      month: 11,
      jumped: false,
    });
  });

  it("month arrows and day clicks inside a category are never overridden", () => {
    // ?cat=dinner&month=2027-01&date=… comes from the arrows / day cells, not from the pill.
    expect(plannerFocus({ today: TODAY, category: "dinner", dateParam: TODAY, monthParam: "2027-01", nextEventDate: "2026-12-04" })).toEqual({
      selected: TODAY,
      year: 2027,
      month: 1,
      jumped: false,
    });
    expect(plannerFocus({ today: TODAY, category: "dinner", dateParam: "2026-12-20", monthParam: undefined, nextEventDate: "2026-12-04" })).toMatchObject({
      selected: "2026-12-20",
      month: 12,
      jumped: false,
    });
  });

  it("pill links carry only the category (All → plain /planner)", () => {
    expect(categoryPillHref("dinner")).toBe("/planner?cat=dinner");
    expect(categoryPillHref(undefined)).toBe("/planner");
  });
});

describe("nextEventDate", () => {
  let store: SqliteStore;
  beforeEach(() => {
    store = new SqliteStore(":memory:");
  });
  afterEach(() => store.close());

  const add = (title: string, category: "dinner" | "bills" | "trip", date: string, done = false) =>
    store.insertPlannerItem(USER, { title, category, date, startTime: null, endTime: null, location: null, notes: null }).then(async (item) => {
      if (done) await store.setPlannerItemDone(USER, item.id, true);
      return item;
    });

  it("finds the earliest event from today on, ignoring past events and other categories", async () => {
    await add("Old dinner", "dinner", "2026-10-01");
    await add("Later dinner", "dinner", "2027-03-01");
    await add("Next dinner", "dinner", "2026-12-04");
    await add("Bill", "bills", "2026-11-30");
    expect(await nextEventDate(store, USER, "dinner", TODAY)).toBe("2026-12-04");
    expect(await nextEventDate(store, USER, "bills", TODAY)).toBe("2026-11-30");
  });

  it("counts an event today, and returns null when only past events exist", async () => {
    await add("Past trip", "trip", "2026-08-01");
    expect(await nextEventDate(store, USER, "trip", TODAY)).toBeNull();
    await add("Today's dinner", "dinner", TODAY, true);
    expect(await nextEventDate(store, USER, "dinner", TODAY)).toBe(TODAY);
  });

  it("only looks at your own events", async () => {
    await store.insertPlannerItem("someone@example.com", { title: "Theirs", category: "bills", date: "2026-12-01", startTime: null, endTime: null, location: null, notes: null });
    expect(await nextEventDate(store, USER, "bills", TODAY)).toBeNull();
  });
});
