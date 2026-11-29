"use server";

// The AI restaurant concierge (lunch or dinner): 1) find options with free tables, 2) you book and confirm it here.

import { getAppContext } from "@/lib/app-context";
import { getBookingProvider } from "@/lib/integrations/booking";
import { isLlmProviderId, resolveConciergeEngine } from "@/lib/integrations/llm";
import { getPlacesProvider } from "@/lib/integrations/places";
import { findReservationOptions, reservationToPlannerItem, type ConciergeResult } from "@/lib/services/concierge";
import { idFrom, refreshAll } from "../action-helpers";

export type AskState = { request: string; result: ConciergeResult } | null;
export type ConfirmState = { ok: boolean; message: string; date?: string } | null;

export async function askConciergeAction(_prev: AskState, form: FormData): Promise<AskState> {
  const { user, store, today } = await getAppContext();
  const request = String(form.get("request") ?? "");
  const settings = await store.getSettings(user.id);

  // A key saved in this browser (optional) is used for this one request and never stored or logged.
  const browserKey = typeof form.get("browserKey") === "string" ? String(form.get("browserKey")) : null;
  const { provider, llm } = resolveConciergeEngine(form.get("provider"), settings.llmProvider, { browserKey });

  const result = await findReservationOptions(store, user.id, request, today, {
    llm,
    engine: provider,
    places: getPlacesProvider(),
    booking: getBookingProvider(),
  });
  return { request, result };
}

/** The model switcher inside the concierge card: remembers your choice (same setting as on the Settings page). */
export async function setConciergeProviderAction(provider: string) {
  const { user, store } = await getAppContext();
  if (!isLlmProviderId(provider)) return;
  await store.updateSettings(user.id, { llmProvider: provider });
}

const text = (form: FormData, name: string, max: number) => String(form.get(name) ?? "").trim().slice(0, max);

export async function confirmReservationAction(_prev: ConfirmState, form: FormData): Promise<ConfirmState> {
  const { user, store } = await getAppContext();

  // A saved place is looked up again (never trusted from the form). Other options only need a name and city.
  let place: { name: string; city: string; country: string | null; mapsUrl: string | null } | null = null;
  if (form.get("placeId")) {
    place = await store.getPlace(user.id, idFrom(form, "placeId"));
    if (!place) return { ok: false, message: "That restaurant is no longer in your saved places." };
  } else {
    const name = text(form, "name", 80);
    if (!name) return { ok: false, message: "Missing the restaurant name." };
    place = { name, city: text(form, "city", 60), country: text(form, "country", 60) || null, mapsUrl: null };
  }

  const result = reservationToPlannerItem(place, {
    date: form.get("date"),
    time: form.get("time"),
    partySize: form.get("partySize"),
    status: form.get("status"),
    platform: form.get("platform"),
  });
  if (!result.ok) return { ok: false, message: result.error };

  await store.insertPlannerItem(user.id, result.value);
  // Keep the saved restaurant's booking status in step with the new plan.
  if (form.get("placeId")) await store.setPlaceBookingStatus(user.id, { name: place.name, city: place.city || null }, result.value.bookingStatus ?? "pending");
  refreshAll();
  const status = form.get("status");
  const when = `${result.value.date} at ${result.value.startTime}`;
  return {
    ok: true,
    message:
      status === "booked"
        ? `Added “${result.value.title}” on ${when} to your planner.`
        : status === "planned"
          ? `Saved “${result.value.title}” on ${when}. It's marked ⏳ Pending booking: tap the pill once you've booked.`
          : `Added “${result.value.title}” on ${when} as requested. Update it once the restaurant replies.`,
    date: result.value.date,
  };
}
