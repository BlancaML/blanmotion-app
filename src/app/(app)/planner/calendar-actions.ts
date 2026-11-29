"use server";

// "Sync your calendars": Google calendars (after Google sign-in) and Apple / .ics links.

import { getAppContext } from "@/lib/app-context";
import { getAuthMode } from "@/lib/auth/config";
import type { GoogleCalendarInfo } from "@/lib/integrations/calendar/google";
import {
  addIcsCalendar,
  listGoogleCalendars,
  setGoogleCalendar,
  syncAllCalendars,
  type GoogleCalendarChoice,
} from "@/lib/services/calendar-sync";
import { refreshAll, type FormState } from "../action-helpers";

const deps = (today: string) => ({ today, now: new Date() });

export type GoogleListState =
  | { ok: true; calendars: GoogleCalendarChoice[] }
  | { ok: false; message: string; needsSignIn: boolean; demo?: boolean };

export async function listGoogleCalendarsAction(): Promise<GoogleListState> {
  const { user, store, today } = await getAppContext();
  if (getAuthMode() !== "supabase") {
    return { ok: false, demo: true, needsSignIn: true, message: "Google calendars connect after “Sign in with Google” is set up (Phase 2)." };
  }
  return listGoogleCalendars(store, user.id, deps(today));
}

export async function setGoogleCalendarAction(info: GoogleCalendarInfo, enabled: boolean): Promise<FormState> {
  const { user, store, today } = await getAppContext();
  if (typeof info?.id !== "string" || typeof info.summary !== "string") return { ok: false, message: "Unknown calendar." };
  const result = await setGoogleCalendar(store, user.id, { id: info.id, summary: info.summary, color: String(info.color), primary: Boolean(info.primary) }, enabled, deps(today));
  refreshAll();
  return { ok: result.ok, message: result.message };
}

export async function addIcsCalendarAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { user, store, today } = await getAppContext();
  const result = await addIcsCalendar(store, user.id, { label: form.get("label"), url: form.get("url") }, deps(today));
  if (result.ok) refreshAll();
  return { ok: result.ok, message: result.message };
}

export async function removeCalendarAction(id: number): Promise<FormState> {
  const { user, store } = await getAppContext();
  if (!Number.isInteger(id)) return { ok: false, message: "Unknown calendar." };
  await store.deleteCalendar(user.id, id);
  refreshAll();
  return { ok: true, message: "Calendar removed, along with its events in your planner." };
}

export async function syncAllCalendarsAction(): Promise<FormState> {
  const { user, store, today } = await getAppContext();
  const results = await syncAllCalendars(store, user.id, deps(today));
  refreshAll();
  if (results.length === 0) return { ok: true, message: "No calendars connected yet." };
  return { ok: results.every((r) => r.ok), message: results.map((r) => r.message).join(" ") };
}
