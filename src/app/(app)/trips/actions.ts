"use server";

// Trips: create, edit, delete, put in / take out of the Planner, and the packing list.

import { redirect } from "next/navigation";
import { getAppContext } from "@/lib/app-context";
import { FeatureNotReadyError, type DataStore, type Trip } from "@/lib/data/types";
import { formatShort } from "@/lib/dates";
import { resolveConciergeEngine } from "@/lib/integrations/llm";
import { describeLlmError } from "@/lib/integrations/llm/types";
import { isTripKind, newPackingItems, packingSuggestions, suggestPackingWithAi, type TripKind } from "@/lib/packing";
import { findSameTrip, tripDaysInPlanner, tripPlannerItems, validateTrip } from "@/lib/trips";
import { fieldsOf, idFrom, refreshAll, type FormState } from "../action-helpers";

const friendly = (error: unknown): FormState => ({
  ok: false,
  message: error instanceof FeatureNotReadyError ? error.message : "Something went wrong. Please try again.",
});

/** The trip's day events currently in the Planner. */
async function plannerDaysOf(store: DataStore, userId: string, trip: Trip) {
  const items = await store.listPlannerItems(userId, { from: trip.startDate, to: trip.endDate, category: "trip" });
  return tripDaysInPlanner(trip, items);
}

export async function createTripAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const result = validateTrip(fieldsOf(form));
  if (!result.ok) return { ok: false, message: result.error };
  let id: number;
  try {
    const same = findSameTrip(await store.listTrips(user.id), result.value);
    if (same) {
      id = same.id;
    } else {
      const trip = await store.insertTrip(user.id, result.value);
      await store.addTripItems(user.id, trip.id, packingSuggestions(trip));
      id = trip.id;
    }
  } catch (error) {
    return friendly(error);
  }
  refreshAll();
  redirect(`/trips/${id}`);
}

/** Change the name, place, dates or notes. If the trip's days are in the Planner, they move with it. */
export async function updateTripAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const id = idFrom(form);
  const result = validateTrip(fieldsOf(form));
  if (!result.ok) return { ok: false, message: result.error };
  const before = await store.getTrip(user.id, id);
  if (!before) return { ok: false, message: "That trip no longer exists." };

  const oldDays = await plannerDaysOf(store, user.id, before);
  const after = (await store.updateTrip(user.id, id, result.value))!;
  let moved = "";
  if (oldDays.length > 0) {
    for (const day of oldDays) await store.deletePlannerItem(user.id, day.id);
    for (const day of tripPlannerItems(after)) await store.insertPlannerItem(user.id, day);
    moved = " Its days in the Planner were updated too.";
  }
  refreshAll();
  return { ok: true, message: `Saved.${moved}` };
}

/** Delete the trip and its packing list, and take its own day events out of the Planner (other plans stay). */
export async function deleteTripAction(form: FormData) {
  const { user, store } = await getAppContext();
  const trip = await store.getTrip(user.id, idFrom(form));
  if (trip) {
    for (const day of await plannerDaysOf(store, user.id, trip)) await store.deletePlannerItem(user.id, day.id);
    await store.deleteTrip(user.id, trip.id);
  }
  refreshAll();
  redirect("/trips");
}

// ---------- In the Planner (only once you're sure) ----------

export async function addTripToPlannerAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const trip = await store.getTrip(user.id, idFrom(form));
  if (!trip) return { ok: false, message: "That trip no longer exists." };
  const have = new Set((await plannerDaysOf(store, user.id, trip)).map((d) => d.date));
  const missing = tripPlannerItems(trip).filter((d) => !have.has(d.date));
  for (const day of missing) await store.insertPlannerItem(user.id, day);
  refreshAll();
  return { ok: true, message: missing.length ? `✈️ Added to your Planner from ${formatShort(trip.startDate)}.` : "It's already in your Planner." };
}

export async function removeTripFromPlannerAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const trip = await store.getTrip(user.id, idFrom(form));
  if (!trip) return { ok: false, message: "That trip no longer exists." };
  const days = await plannerDaysOf(store, user.id, trip);
  for (const day of days) await store.deletePlannerItem(user.id, day.id);
  refreshAll();
  return { ok: true, message: days.length ? "Taken out of your Planner (the trip page stays)." : "It wasn't in your Planner." };
}

// ---------- Packing list ----------

export async function addPackingItemAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const text = String(form.get("text") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!text) return { ok: false, message: "Type something to pack, e.g. “Swimsuit”." };
  const tripId = idFrom(form, "tripId");
  if ((await store.listTripItems(user.id, tripId)).length >= 100) return { ok: false, message: "This packing list is full (100 items)." };
  await store.addTripItems(user.id, tripId, [text]);
  refreshAll();
  return { ok: true, message: `Added ${text}.` };
}

/**
 * "✨ Suggest items": adds what's missing for this place, season, length and kind of trip.
 * With an AI chosen in Settings it also asks for place-specific extras; if the AI is slow or fails, the rules still answer.
 */
export async function suggestPackingAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const trip = await store.getTrip(user.id, idFrom(form, "tripId"));
  if (!trip) return { ok: false, message: "That trip no longer exists." };
  const kinds = form.getAll("kind").filter(isTripKind) as TripKind[];
  const chosen: TripKind[] = kinds.length ? kinds : ["city"];
  const existing = (await store.listTripItems(user.id, trip.id)).map((i) => i.text);

  let fromRules = newPackingItems(existing, packingSuggestions(trip, chosen));
  let fromAi: string[] = [];
  let note = "";
  if (form.get("useAi") === "1") {
    const settings = await store.getSettings(user.id);
    const browserKey = typeof form.get("browserKey") === "string" ? String(form.get("browserKey")) : null;
    const { llm } = resolveConciergeEngine(null, settings.llmProvider, { browserKey });
    if (llm) {
      try {
        fromAi = newPackingItems([...existing, ...fromRules], await suggestPackingWithAi(llm, trip, chosen, [...existing, ...fromRules]));
      } catch (error) {
        console.warn(`[packing] ${llm.label} failed:`, describeLlmError(error));
        note = ` ${llm.label} couldn't answer just now, so these are the built-in suggestions.`;
      }
    } else {
      note = " (Pick an AI in Settings for place-specific extras.)";
    }
  }
  fromRules = fromRules.slice(0, 100 - existing.length);
  const all = [...fromRules, ...fromAi].slice(0, Math.max(0, 100 - existing.length));
  if (all.length === 0) return { ok: true, message: `Your list already has everything we'd suggest.${note}` };
  await store.addTripItems(user.id, trip.id, all);
  refreshAll();
  const ai = fromAi.length ? `, ${fromAi.length} of them place-specific ideas from the AI` : "";
  return { ok: true, message: `Added ${all.length} ${all.length === 1 ? "item" : "items"}${ai}.${note}` };
}

export async function setPackedAction(itemId: number, packed: boolean) {
  const { user, store } = await getAppContext();
  await store.setTripItemPacked(user.id, itemId, packed);
  refreshAll();
}

export async function deletePackingItemAction(itemId: number) {
  const { user, store } = await getAppContext();
  await store.deleteTripItem(user.id, itemId);
  refreshAll();
}

export async function clearPackedAction(form: FormData) {
  const { user, store } = await getAppContext();
  const tripId = idFrom(form, "tripId");
  for (const item of await store.listTripItems(user.id, tripId)) await store.deleteTripItem(user.id, item.id);
  refreshAll();
}
