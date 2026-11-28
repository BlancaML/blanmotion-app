// Habit completion & points, tested against a throwaway in-memory database.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SqliteStore } from "@/lib/data/sqlite";
import { addDays } from "@/lib/dates";
import { PERFECT_DAY_BONUS, computeStreak, getLevel, isDueOn } from "@/lib/points";
import { ensureUserSetup } from "@/lib/services/dashboard";
import { getHabitViews, setHabitDone, validateNewHabit } from "@/lib/services/habits";
import { setPlannerItemDone } from "@/lib/services/planner";

const USER = "test@example.com";
const TODAY = "2026-11-25"; // a Wednesday

let store: SqliteStore;

beforeEach(async () => {
  store = new SqliteStore(":memory:");
  await ensureUserSetup(store, USER);
});
afterEach(() => store.close());

const habitNamed = async (name: string) => (await store.listHabits(USER)).find((h) => h.name === name)!;

describe("starter data", () => {
  it("gives a new user the 8 default habits", async () => {
    const names = (await store.listHabits(USER)).map((h) => h.name);
    expect(names).toEqual([
      "Read",
      "Workout",
      "Walk",
      "Drink Water",
      "Meditation",
      "Working Hours",
      "Water Plants",
      "Walk the Dog",
    ]);
  });

  it("only runs once (no duplicates)", async () => {
    await ensureUserSetup(store, USER);
    expect(await store.listHabits(USER)).toHaveLength(8);
  });
});

describe("completing habits", () => {
  it("earns the habit's points", async () => {
    const read = await habitNamed("Read");
    const result = await setHabitDone(store, USER, read.id, TODAY, true);
    expect(result.pointsChange).toBe(read.points);
    expect(await store.sumPoints(USER)).toBe(read.points);
  });

  it("can't earn points twice for the same habit on the same day", async () => {
    const read = await habitNamed("Read");
    await setHabitDone(store, USER, read.id, TODAY, true);
    const second = await setHabitDone(store, USER, read.id, TODAY, true);
    expect(second.pointsChange).toBe(0);
    expect(await store.sumPoints(USER)).toBe(read.points);
  });

  it("takes the points back when un-checked", async () => {
    const read = await habitNamed("Read");
    await setHabitDone(store, USER, read.id, TODAY, true);
    const undo = await setHabitDone(store, USER, read.id, TODAY, false);
    expect(undo.pointsChange).toBe(-read.points);
    expect(await store.sumPoints(USER)).toBe(0);
  });

  it("shows the habit as done today", async () => {
    const walk = await habitNamed("Walk");
    await setHabitDone(store, USER, walk.id, TODAY, true);
    const view = (await getHabitViews(store, USER, TODAY)).find((h) => h.id === walk.id)!;
    expect(view.doneToday).toBe(true);
    expect(view.streak).toBe(1);
  });

  it("adds a perfect-day bonus once every due habit is done, and removes it if one is undone", async () => {
    const habits = await store.listHabits(USER);
    const due = habits.filter((h) => isDueOn(h.daysOfWeek, TODAY));
    for (const h of due) await setHabitDone(store, USER, h.id, TODAY, true);

    const habitPoints = due.reduce((sum, h) => sum + h.points, 0);
    expect(await store.sumPoints(USER)).toBe(habitPoints + PERFECT_DAY_BONUS);

    await setHabitDone(store, USER, due[0].id, TODAY, false);
    expect(await store.sumPoints(USER)).toBe(habitPoints - due[0].points);
  });

  it("refuses an unknown habit", async () => {
    await expect(setHabitDone(store, USER, 9999, TODAY, true)).rejects.toThrow("Habit not found");
  });

  it("keeps each user's habits private", async () => {
    const read = await habitNamed("Read");
    await expect(setHabitDone(store, "someone-else@example.com", read.id, TODAY, true)).rejects.toThrow();
  });
});

describe("planner points", () => {
  it("earns points for finishing an item and removes them when reopened", async () => {
    const item = await store.insertPlannerItem(USER, {
      title: "Pay rent",
      category: "bills",
      date: TODAY,
      startTime: null,
      endTime: null,
      location: null,
      notes: null,
    });
    await setPlannerItemDone(store, USER, item.id, true, TODAY);
    expect(await store.sumPoints(USER)).toBe(5);
    await setPlannerItemDone(store, USER, item.id, false, TODAY);
    expect(await store.sumPoints(USER)).toBe(0);
  });
});

describe("streaks", () => {
  const everyDay = "0123456";

  it("counts consecutive days ending today", () => {
    const done = [TODAY, addDays(TODAY, -1), addDays(TODAY, -2)];
    expect(computeStreak(done, everyDay, TODAY)).toBe(3);
  });

  it("isn't broken just because today isn't done yet", () => {
    const done = [addDays(TODAY, -1), addDays(TODAY, -2)];
    expect(computeStreak(done, everyDay, TODAY)).toBe(2);
  });

  it("stops at the first missed day", () => {
    const done = [TODAY, addDays(TODAY, -2)];
    expect(computeStreak(done, everyDay, TODAY)).toBe(1);
  });

  it("skips days the habit isn't scheduled", () => {
    // Mon/Wed/Fri habit. TODAY is Wednesday; Monday (−2) and last Friday (−5) done.
    const done = [TODAY, addDays(TODAY, -2), addDays(TODAY, -5)];
    expect(computeStreak(done, "135", TODAY)).toBe(3);
  });
});

describe("levels", () => {
  it("starts as a Seedling and moves up with points", () => {
    expect(getLevel(0).current.name).toBe("Seedling");
    expect(getLevel(250).current.name).toBe("Sprout");
    expect(getLevel(5000).next).toBeNull();
  });
});

describe("new habit form", () => {
  it("accepts a valid habit", () => {
    const result = validateNewHabit({ name: " Stretch ", icon: "🧘", points: "10", days: ["1", "3"] });
    expect(result).toEqual({
      ok: true,
      value: { name: "Stretch", icon: "🧘", target: null, points: 10, daysOfWeek: "13" },
    });
  });

  it("rejects a habit with no name or no days", () => {
    expect(validateNewHabit({ name: "", days: ["1"] }).ok).toBe(false);
    expect(validateNewHabit({ name: "Stretch", days: [] }).ok).toBe(false);
  });
});
