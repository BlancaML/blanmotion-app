// Planner rules: adding, completing (with points) and validating calendar items.

import { notesForBookingStatus, restaurantFromItem, tracksBooking, type BookingStatus } from "../booking-status";
import { isCategoryId, type CategoryId } from "../categories";
import { isValidISODate, type ISODate } from "../dates";
import { PLANNER_ITEM_POINTS } from "../points";
import type { DataStore, NewPlannerItem } from "../data/types";

const plannerRefKey = (id: number) => `planner:${id}`;

/** Edit an item. Its done/not-done state and any points it earned stay as they are. */
export async function updatePlannerItem(store: DataStore, userId: string, itemId: number, item: NewPlannerItem) {
  const updated = await store.updatePlannerItem(userId, itemId, item);
  if (!updated) throw new Error("Planner item not found");
  return updated;
}

/** Delete an item and take back the points it earned, as if it never existed. */
export async function deletePlannerItem(store: DataStore, userId: string, itemId: number) {
  await store.deletePlannerItem(userId, itemId);
  await store.removePoints(userId, plannerRefKey(itemId));
}

export async function setPlannerItemDone(
  store: DataStore,
  userId: string,
  itemId: number,
  done: boolean,
  today: ISODate,
) {
  const item = await store.getPlannerItem(userId, itemId);
  if (!item) throw new Error("Planner item not found");

  await store.setPlannerItemDone(userId, itemId, done);
  if (done) {
    await store.addPoints(userId, {
      source: "planner",
      refKey: plannerRefKey(itemId),
      points: PLANNER_ITEM_POINTS,
      description: `✔️ ${item.title}`,
      date: today,
    });
  } else {
    await store.removePoints(userId, plannerRefKey(itemId));
  }
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const optionalText = (value: unknown, max: number) => {
  const text = String(value ?? "").trim();
  return text ? text.slice(0, max) : null;
};

export function validateNewPlannerItem(input: Record<string, unknown>):
  | { ok: true; value: NewPlannerItem }
  | { ok: false; error: string } {
  const title = String(input.title ?? "").trim();
  if (!title) return { ok: false, error: "Please add a title." };
  if (title.length > 100) return { ok: false, error: "Titles can be at most 100 characters." };

  if (!isCategoryId(input.category)) return { ok: false, error: "Please choose a category." };
  if (!isValidISODate(input.date)) return { ok: false, error: "Please choose a valid date." };

  const startTime = optionalText(input.startTime, 5);
  const endTime = optionalText(input.endTime, 5);
  if (startTime && !TIME.test(startTime)) return { ok: false, error: "Start time must look like 09:30." };
  if (endTime && !TIME.test(endTime)) return { ok: false, error: "End time must look like 17:00." };
  if (startTime && endTime && endTime < startTime) {
    return { ok: false, error: "End time can't be before the start time." };
  }

  return {
    ok: true,
    value: {
      title,
      category: input.category,
      date: input.date,
      startTime,
      endTime,
      location: optionalText(input.location, 100),
      notes: optionalText(input.notes, 500),
    },
  };
}

// ---------- Dinner booking status (⏳ pending ⇄ ✅ booked) ----------

/**
 * Mark a dinner plan as booked / pending: updates the status, rewrites the note to match
 * ("not booked yet" → "✅ Booked"), and marks the matching saved restaurant too (if you have one).
 */
export async function setDinnerBookingStatus(store: DataStore, userId: string, itemId: number, status: BookingStatus) {
  const item = await store.getPlannerItem(userId, itemId);
  if (!item || !tracksBooking(item)) return { ok: false as const, message: "That dinner plan wasn't found." };
  const updated = await store.setPlannerBookingStatus(userId, itemId, status, notesForBookingStatus(item.notes, status));
  if (!updated) return { ok: false as const, message: "That dinner plan wasn't found." };
  const restaurant = restaurantFromItem(item);
  const placesUpdated = restaurant ? await store.setPlaceBookingStatus(userId, restaurant, status) : 0;
  return {
    ok: true as const,
    item: updated,
    placesUpdated,
    message: status === "booked" ? `✅ “${item.title}” is booked.` : `⏳ “${item.title}” is back to pending.`,
  };
}

/** The date of the earliest event in this category from today on (synced events included), or null. */
export async function nextEventDate(store: DataStore, userId: string, category: CategoryId, today: ISODate): Promise<ISODate | null> {
  const [first] = await store.listPlannerItems(userId, { from: today, category, limit: 1 });
  return first?.date ?? null;
}
