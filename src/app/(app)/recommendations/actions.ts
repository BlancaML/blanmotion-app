"use server";

// Ideas: the fridge, fresh meal ideas, recipes from your fridge, and adding meals / groceries.

import { getAppContext } from "@/lib/app-context";
import { getCategory } from "@/lib/categories";
import { formatShort } from "@/lib/dates";
import { ideaLocation, ideaToPlannerItems, ideaToWishlistPlace, withoutDuplicates } from "@/lib/ideas";
import { FeatureNotReadyError, type DataStore, type NewPlannerItem, type Recommendation } from "@/lib/data/types";
import { findSameTrip, packingSuggestions, validateTrip } from "@/lib/trips";
import { resolveConciergeEngine } from "@/lib/integrations/llm";
import { RECIPES, toRecipe, validateRecipe, type Recipe } from "@/lib/recipes";
import { groceriesFor, mealToPlannerItem, moreMealIdeas, setFridgeItem, suggestFromFridge } from "@/lib/services/meals";
import { refreshAll, type FormState } from "../action-helpers";

/** The AI chosen in Settings / the concierge switcher, plus a browser-saved key if one was sent. */
async function engineFor(form: FormData | null) {
  const { user, store } = await getAppContext();
  const settings = await store.getSettings(user.id);
  const browserKey = form && typeof form.get("browserKey") === "string" ? String(form.get("browserKey")) : null;
  return resolveConciergeEngine(null, settings.llmProvider, { browserKey });
}

/** A recipe sent back from the page: catalogue recipes are re-read from the catalogue, others are re-checked. */
function recipeFrom(form: FormData): Recipe | null {
  try {
    const raw = JSON.parse(String(form.get("recipe") ?? "null")) as { id?: string; source?: string } | null;
    const catalog = raw?.source === "catalog" ? RECIPES.find((r) => r.id === raw.id) : undefined;
    return catalog ? toRecipe(catalog) : validateRecipe(raw, raw?.source === "quick" ? "quick" : "ai");
  } catch {
    return null;
  }
}

// ---------- Fridge ----------

export async function setFridgeItemAction(name: string, inFridge: boolean): Promise<FormState> {
  const { user, store } = await getAppContext();
  const result = await setFridgeItem(store, user.id, name, inFridge);
  if (!result.ok) return { ok: false, message: result.error };
  refreshAll();
  return { ok: true, message: inFridge ? `Added ${result.name}.` : `Removed ${result.name}.` };
}

export async function addFridgeItemAction(_prev: FormState, form: FormData): Promise<FormState> {
  return setFridgeItemAction(String(form.get("name") ?? ""), true);
}

// ---------- Ideas ----------

export async function moreMealsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const { llm } = await engineFor(form);
  const result = await moreMealIdeas(store, user.id, { llm });
  refreshAll();
  return { ok: true, message: result.message };
}

export type FridgeSuggestState =
  | { ok: true; recipes: Recipe[]; notice: string | null; byAi: boolean }
  | { ok: false; message: string }
  | null;

export async function suggestFromFridgeAction(_prev: FridgeSuggestState, form: FormData): Promise<FridgeSuggestState> {
  const { user, store } = await getAppContext();
  const fridge = await store.listFridgeItems(user.id);
  const { llm } = await engineFor(form);
  const result = await suggestFromFridge(fridge, { llm });
  if (!result.ok) return { ok: false, message: result.message };
  return { ok: true, recipes: result.recipes, notice: result.notice, byAi: result.engine !== "demo" };
}

// ---------- Planner + groceries ----------

export async function addMealToPlannerAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const recipe = recipeFrom(form);
  if (!recipe) return { ok: false, message: "That recipe couldn't be read. Please try again." };
  const result = mealToPlannerItem(recipe, { date: form.get("date"), time: form.get("time") });
  if (!result.ok) return { ok: false, message: result.error };
  await store.insertPlannerItem(user.id, result.value);
  refreshAll();
  return { ok: true, message: `Added “${recipe.title}” to your planner on ${result.value.date} at ${result.value.startTime}.` };
}

export async function addGroceriesAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store, today } = await getAppContext();
  const recipe = recipeFrom(form);
  if (!recipe) return { ok: false, message: "That recipe couldn't be read. Please try again." };
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(form.get("date"))) ? String(form.get("date")) : today;
  const fridge = await store.listFridgeItems(user.id);
  const { value, items } = groceriesFor(recipe, fridge, date);
  if (items.length === 0) return { ok: true, message: "You already have everything for this recipe!" };
  await store.insertPlannerItem(user.id, value);
  refreshAll();
  return { ok: true, message: `Added ${items.length} ${items.length === 1 ? "item" : "items"} to your grocery list for ${date}.` };
}

// ---------- Ideas → Wishlist / Planner ----------

async function ideaFrom(form: FormData) {
  const { user, store, today } = await getAppContext();
  const id = Number(form.get("id"));
  const idea = Number.isInteger(id) ? (await store.listRecommendations(user.id)).find((r) => r.id === id) : undefined;
  return { user, store, today, idea };
}

/** "✨ Save to Wishlist": the place goes to the Wishlist on /places, with its city, country and notes filled in. */
export async function saveIdeaToWishlistAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store, idea } = await ideaFrom(form);
  if (!idea) return { ok: false, message: "That idea no longer exists." };
  const result = ideaToWishlistPlace(idea, { city: form.get("city"), country: form.get("country") });
  if (!result.ok) return { ok: false, message: result.error };
  const existing = await store.listPlaces(user.id, { city: result.value.city });
  const twin = existing.find((p) => p.name.toLowerCase() === result.value.name.toLowerCase());
  if (twin) {
    return { ok: true, message: twin.status === "wishlist" ? `“${twin.name}” is already in your Wishlist.` : `“${twin.name}” is already in your Favourite Places.` };
  }
  const saved = await store.insertPlace(user.id, result.value);
  refreshAll();
  if (saved.status !== "wishlist") {
    // Live database without the status column yet (see supabase/schema.sql).
    return { ok: true, message: `Saved “${saved.name}” to Places. To keep it in a separate Wishlist, run supabase/schema.sql once.` };
  }
  return { ok: true, message: `✨ Saved “${saved.name}” to your Wishlist.` };
}

/** "📅 Add to Planner" / "📚 Add to Readings": the idea goes on the calendar from the start date (to the end date). */
export async function addIdeaToPlannerAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store, today, idea } = await ideaFrom(form);
  if (!idea) return { ok: false, message: "That idea no longer exists." };
  const result = ideaToPlannerItems(idea, { start: form.get("start"), end: form.get("end"), category: form.get("category"), today });
  if (!result.ok) return { ok: false, message: result.error };
  const first = result.items[0];
  const label = getCategory(first.category);
  const existing = await store.listPlannerItems(user.id, { from: first.date, to: result.items.at(-1)!.date, category: first.category });
  const { fresh, skipped } = withoutDuplicates(result.items, existing);
  if (fresh.length === 0) return { ok: true, message: `${label.icon} Already in your Planner on ${formatShort(first.date)}, nothing added twice.` };
  for (const item of fresh) await store.insertPlannerItem(user.id, item);
  const tripNote = first.category === "trip" ? await ensureTripFor(user.id, store, idea, result.items) : "";
  refreshAll();
  const span = fresh.length > 1 && first.category !== "readings" ? ` (${fresh.length} days)` : "";
  const note = skipped ? ` ${skipped} ${skipped === 1 ? "day was" : "days were"} already there.` : "";
  return { ok: true, message: `${label.icon} Added to ${label.label} from ${formatShort(fresh[0].date)}${span}.${note}${tripNote}` };
}

/** A trip planned from an idea also gets its own page under Trips (once; with a starter packing list). */
async function ensureTripFor(userId: string, store: DataStore, idea: Recommendation, items: NewPlannerItem[]): Promise<string> {
  const where = ideaLocation(idea.title);
  if (!where) return "";
  const result = validateTrip({ city: where.city, country: where.country, startDate: items[0].date, endDate: items.at(-1)!.date, name: `${where.city} trip` });
  if (!result.ok) return "";
  try {
    if (findSameTrip(await store.listTrips(userId), result.value)) return "";
    const trip = await store.insertTrip(userId, result.value);
    await store.addTripItems(userId, trip.id, packingSuggestions(trip));
    return " ✈️ It's under Trips too, with a packing list.";
  } catch (error) {
    if (error instanceof FeatureNotReadyError) return "";
    throw error;
  }
}
