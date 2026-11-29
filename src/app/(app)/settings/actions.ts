"use server";

// Saving settings: AI provider, alerts and the calendar feed.

import { randomBytes } from "node:crypto";
import { getAppContext } from "@/lib/app-context";
import { getProviderInfo, isLlmProviderId } from "@/lib/integrations/llm";
import { ALERT_DAY_OPTIONS } from "@/lib/services/alerts";
import { refreshAll, type FormState } from "../action-helpers";

export async function saveAiSettingsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const provider = form.get("llmProvider");
  if (!isLlmProviderId(provider)) return { ok: false, message: "Please choose a provider." };
  await store.updateSettings(user.id, { llmProvider: provider });
  refreshAll();
  return { ok: true, message: `Saved. The concierge now uses ${getProviderInfo(provider).label}.` };
}

export async function saveAlertSettingsAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store } = await getAppContext();
  const days = Number(form.get("alertDaysAhead"));
  if (!ALERT_DAY_OPTIONS.includes(days)) return { ok: false, message: "Please choose how far ahead to look." };
  await store.updateSettings(user.id, {
    alertInApp: form.get("alertInApp") === "on",
    alertBrowser: form.get("alertBrowser") === "on",
    alertEmailDigest: form.get("alertEmailDigest") === "on",
    alertDaysAhead: days,
  });
  refreshAll();
  return { ok: true, message: "Alert preferences saved." };
}

/** Create (or replace) the secret feed address. Replacing it stops the old address working. */
export async function resetCalendarFeedAction() {
  const { user, store } = await getAppContext();
  await store.updateSettings(user.id, { calendarToken: randomBytes(24).toString("base64url") });
  refreshAll();
}

export async function disableCalendarFeedAction() {
  const { user, store } = await getAppContext();
  await store.updateSettings(user.id, { calendarToken: null });
  refreshAll();
}
