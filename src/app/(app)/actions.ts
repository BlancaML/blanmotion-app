"use server";

// "Server actions": functions that run on the server when you press a button
// or submit a form. Each one checks you're allowed in (getAppContext) first.

import { revalidatePath } from "next/cache";
import { getAppContext } from "@/lib/app-context";
import { isValidISODate } from "@/lib/dates";
import type { RecommendationKind } from "@/lib/data/types";
import { setHabitDone, validateNewHabit } from "@/lib/services/habits";
import { setPlannerItemDone, validateNewPlannerItem } from "@/lib/services/planner";
import { planVisit, shufflePicks, toggleFavorite } from "@/lib/services/recommendations";

export type FormState = { ok: boolean; message: string } | null;

/** Re-render every page so points, streaks and lists update everywhere. */
const refreshAll = () => revalidatePath("/", "layout");

const idFrom = (form: FormData, key = "id") => {
  const id = Number(form.get(key));
  if (!Number.isInteger(id) || id <= 0) throw new Error(`Invalid ${key}`);
  return id;
};

// ---------- Habits ----------

export async function toggleHabitAction(form: FormData) {
  const { user, store, today } = await getAppContext();
  const date = form.get("date");
  await setHabitDone(
    store,
    user.id,
    idFrom(form, "habitId"),
    isValidISODate(date) ? date : today,
    form.get("done") === "true",
  );
  refreshAll();
}

export async function createHabitAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const result = validateNewHabit({
    name: form.get("name"),
    icon: form.get("icon"),
    target: form.get("target"),
    points: form.get("points"),
    days: form.getAll("days"),
  });
  if (!result.ok) return { ok: false, message: result.error };
  await store.insertHabit(user.id, result.value);
  refreshAll();
  return { ok: true, message: `Added “${result.value.name}”.` };
}

export async function archiveHabitAction(form: FormData) {
  const { user, store } = await getAppContext();
  await store.archiveHabit(user.id, idFrom(form, "habitId"));
  refreshAll();
}

// ---------- Planner ----------

export async function togglePlannerItemAction(form: FormData) {
  const { user, store, today } = await getAppContext();
  await setPlannerItemDone(store, user.id, idFrom(form), form.get("done") === "true", today);
  refreshAll();
}

export async function createPlannerItemAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const result = validateNewPlannerItem(Object.fromEntries(form));
  if (!result.ok) return { ok: false, message: result.error };
  await store.insertPlannerItem(user.id, result.value);
  refreshAll();
  return { ok: true, message: `Added “${result.value.title}”.` };
}

export async function deletePlannerItemAction(form: FormData) {
  const { user, store } = await getAppContext();
  await store.deletePlannerItem(user.id, idFrom(form));
  refreshAll();
}

// ---------- Recommendations ----------

const KINDS: RecommendationKind[] = ["meal", "book", "place"];

export async function shuffleAction(form: FormData) {
  const { user, store } = await getAppContext();
  const kind = form.get("kind") as RecommendationKind;
  if (!KINDS.includes(kind)) throw new Error("Invalid kind");
  await shufflePicks(store, user.id, kind);
  refreshAll();
}

export async function toggleFavoriteAction(form: FormData) {
  const { user, store } = await getAppContext();
  await toggleFavorite(store, user.id, idFrom(form));
  refreshAll();
}

export async function planVisitAction(form: FormData) {
  const { user, store, today } = await getAppContext();
  await planVisit(store, user.id, idFrom(form), today);
  refreshAll();
}
