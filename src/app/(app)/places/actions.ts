"use server";

// Saving, editing and deleting places.

import { redirect } from "next/navigation";
import { getAppContext } from "@/lib/app-context";
import { validateNewPlace } from "@/lib/places";
import { fieldsOf, idFrom, refreshAll, type FormState } from "../action-helpers";

export async function createPlaceAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const result = validateNewPlace(fieldsOf(form));
  if (!result.ok) return { ok: false, message: result.error };
  await store.insertPlace(user.id, result.value);
  refreshAll();
  return { ok: true, message: `Saved “${result.value.name}”.` };
}

export async function updatePlaceAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const result = validateNewPlace(fieldsOf(form));
  if (!result.ok) return { ok: false, message: result.error };
  const updated = await store.updatePlace(user.id, idFrom(form), result.value);
  if (!updated) return { ok: false, message: "That place no longer exists." };
  refreshAll();
  redirect(`/places?country=${encodeURIComponent(updated.country ?? "")}&city=${encodeURIComponent(updated.city)}`);
}

export async function deletePlaceAction(form: FormData) {
  const { user, store } = await getAppContext();
  await store.deletePlace(user.id, idFrom(form));
  refreshAll();
  if (form.get("returnTo") === "places") redirect("/places");
}

/** "Save" on a search result: one click, with the rating you picked. */
export async function saveSuggestionAction(form: FormData) {
  const { user, store } = await getAppContext();
  const fields = fieldsOf(form);
  const result = validateNewPlace({ ...fields, notes: fields.address ? `📍 ${fields.address}` : "" });
  if (!result.ok) throw new Error(result.error);
  await store.insertPlace(user.id, result.value);
  refreshAll();
}
