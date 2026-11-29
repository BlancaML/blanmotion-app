"use server";

// Saving, editing and deleting places.

import { redirect } from "next/navigation";
import { getAppContext } from "@/lib/app-context";
import { isPlaceStatus, validateNewPlace } from "@/lib/places";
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

/** "❤️ Save" / "✨ Wishlist" on a search result: one click (favourites keep the rating you picked). */
export async function saveSuggestionAction(form: FormData) {
  const { user, store } = await getAppContext();
  const fields = fieldsOf(form);
  const status = isPlaceStatus(fields.status) ? fields.status : "favorite";
  const result = validateNewPlace({ ...fields, status, notes: fields.address ? `📍 ${fields.address}` : "" });
  if (!result.ok) throw new Error(result.error);
  await store.insertPlace(user.id, result.value);
  refreshAll();
}

/** Move a place between ❤️ Favourite Places and ✨ Wishlist (with your rating, once you've been). */
export async function setPlaceStatusAction(form: FormData) {
  const { user, store } = await getAppContext();
  const status = form.get("status");
  if (!isPlaceStatus(status)) throw new Error("Unknown list.");
  const rating = Number(form.get("rating"));
  await store.setPlaceStatus(user.id, idFrom(form), status, Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : undefined);
  refreshAll();
}
