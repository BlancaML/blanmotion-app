"use server";

// "Server actions": functions that run on the server when you press a button
// or submit a form. Each one checks you're allowed in (getAppContext) first.
// Places, the concierge and settings have their own action files next to their pages.

import { redirect } from "next/navigation";
import { getAppContext } from "@/lib/app-context";
import { safeNextPath } from "@/lib/auth/access";
import { isBookingStatus } from "@/lib/booking-status";
import { isValidISODate } from "@/lib/dates";
import type { RecommendationKind } from "@/lib/data/types";
import { deleteHabit, setHabitDone, updateHabit, validateNewHabit } from "@/lib/services/habits";
import {
  deletePlannerItem,
  setDinnerBookingStatus,
  setPlannerItemDone,
  updatePlannerItem,
  validateNewPlannerItem,
} from "@/lib/services/planner";
import { planVisit, shufflePicks, toggleFavorite } from "@/lib/services/recommendations";
import { fieldsOf, idFrom, refreshAll, type FormState } from "./action-helpers";

export type { FormState } from "./action-helpers";

const habitInput = (form: FormData) => ({
  name: form.get("name"),
  icon: form.get("icon"),
  target: form.get("target"),
  points: form.get("points"),
  days: form.getAll("days"),
});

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
  const result = validateNewHabit(habitInput(form));
  if (!result.ok) return { ok: false, message: result.error };
  await store.insertHabit(user.id, result.value);
  refreshAll();
  return { ok: true, message: `Added “${result.value.name}”.` };
}

export async function updateHabitAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store, today } = await getAppContext();
  const result = validateNewHabit(habitInput(form));
  if (!result.ok) return { ok: false, message: result.error };
  await updateHabit(store, user.id, idFrom(form, "habitId"), result.value, today);
  refreshAll();
  redirect("/habits");
}

export async function archiveHabitAction(form: FormData) {
  const { user, store } = await getAppContext();
  await store.archiveHabit(user.id, idFrom(form, "habitId"));
  refreshAll();
  if (form.get("returnTo")) redirect(safeNextPath(form.get("returnTo")));
}

export async function deleteHabitAction(form: FormData) {
  const { user, store, today } = await getAppContext();
  await deleteHabit(store, user.id, idFrom(form, "habitId"), today);
  refreshAll();
  redirect("/habits");
}

// ---------- Planner ----------

export async function togglePlannerItemAction(form: FormData) {
  const { user, store, today } = await getAppContext();
  await setPlannerItemDone(store, user.id, idFrom(form), form.get("done") === "true", today);
  refreshAll();
}

/** ⏳ pending ⇄ ✅ booked for a dinner plan (the pill, the "Mark as booked" button and the welcome-back prompt). */
export async function setBookingStatusAction(form: FormData): Promise<{ ok: boolean; message: string }> {
  const status = form.get("status");
  if (!isBookingStatus(status)) return { ok: false, message: "Unknown booking status." };
  const { user, store } = await getAppContext();
  const result = await setDinnerBookingStatus(store, user.id, idFrom(form), status);
  if (result.ok) refreshAll();
  return { ok: result.ok, message: result.message };
}

export async function createPlannerItemAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const result = validateNewPlannerItem(fieldsOf(form));
  if (!result.ok) return { ok: false, message: result.error };
  await store.insertPlannerItem(user.id, result.value);
  refreshAll();
  return { ok: true, message: `Added “${result.value.title}”.` };
}

export async function updatePlannerItemAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const result = validateNewPlannerItem(fieldsOf(form));
  if (!result.ok) return { ok: false, message: result.error };
  const item = await updatePlannerItem(store, user.id, idFrom(form), result.value);
  refreshAll();
  redirect(`/planner?date=${item.date}`);
}

export async function deletePlannerItemAction(form: FormData) {
  const { user, store } = await getAppContext();
  await deletePlannerItem(store, user.id, idFrom(form));
  refreshAll();
  if (form.get("returnTo")) redirect(safeNextPath(form.get("returnTo")));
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
