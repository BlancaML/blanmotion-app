"use client";

// "Sync your calendars": one button on the Planner that opens a panel to manage
// several Google calendars (after Google sign-in) and any number of Apple iCloud / .ics links.

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import {
  addIcsCalendarAction,
  listGoogleCalendarsAction,
  removeCalendarAction,
  setGoogleCalendarAction,
  syncAllCalendarsAction,
  type GoogleListState,
} from "@/app/(app)/planner/calendar-actions";
import type { FormState } from "@/app/(app)/action-helpers";
import type { ConnectedCalendar } from "@/lib/data/types";
import { SubmitButton } from "./SubmitButton";

export type CalendarSummary = Pick<ConnectedCalendar, "id" | "kind" | "externalId" | "label" | "color" | "enabled" | "lastSyncedAt" | "lastError">;

const timeAgo = (iso: string | null) => {
  if (!iso) return "never synced";
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "synced just now";
  if (minutes < 60) return `synced ${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `synced ${hours} h ago` : `synced ${Math.round(hours / 24)} days ago`;
};

/** Show only the host of a private calendar link (the rest of it is a secret). */
const shortLink = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "calendar link";
  }
};

function Message({ state }: { state: FormState }) {
  if (!state) return null;
  return (
    <p role="status" className={`rounded-lg px-3 py-2 text-xs ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
      {state.message}
    </p>
  );
}

export function CalendarSyncButton({ calendars, googleSignIn }: { calendars: CalendarSummary[]; googleSignIn: boolean }) {
  const [open, setOpen] = useState(false);
  const connected = calendars.length;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-stone-700"
      >
        🔄 Sync your calendars
        {connected > 0 && <span className="rounded-full bg-white/20 px-1.5 text-xs tabular-nums">{connected}</span>}
      </button>
      {open && <CalendarSyncDialog calendars={calendars} googleSignIn={googleSignIn} onClose={() => setOpen(false)} />}
    </>
  );
}

function CalendarSyncDialog({
  calendars,
  googleSignIn,
  onClose,
}: {
  calendars: CalendarSummary[];
  googleSignIn: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [google, setGoogle] = useState<GoogleListState | null>(null);
  const [message, setMessage] = useState<FormState>(null);
  const [busy, startBusy] = useTransition();
  const [addState, addIcs] = useActionState<FormState, FormData>(addIcsCalendarAction, null);
  const icsCalendars = calendars.filter((c) => c.kind === "ics");
  const googleSaved = calendars.filter((c) => c.kind === "google");

  useEffect(() => {
    dialog.current?.showModal();
    // Load your Google calendars when the panel opens.
    let cancelled = false;
    listGoogleCalendarsAction().then((result) => !cancelled && setGoogle(result));
    return () => {
      cancelled = true;
    };
  }, []);

  const run = (task: () => Promise<FormState>, refreshGoogle = false) =>
    startBusy(async () => {
      setMessage(await task());
      if (refreshGoogle) setGoogle(await listGoogleCalendarsAction());
    });

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      aria-labelledby="sync-title"
      className="fixed inset-y-0 right-0 left-auto m-0 h-full max-h-none w-full max-w-md overflow-y-auto bg-[#fbfaf8] p-0 text-stone-800 shadow-2xl backdrop:bg-stone-900/40"
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-stone-200 bg-[#fbfaf8]/95 px-5 py-4 backdrop-blur">
        <div>
          <h2 id="sync-title" className="text-lg font-semibold text-stone-900">Sync your calendars</h2>
          <p className="text-xs text-stone-500">Events from these calendars appear in your planner, with their colour. Each event is added only once.</p>
        </div>
        <button type="button" onClick={() => dialog.current?.close()} className="rounded-lg p-2 text-stone-500 hover:bg-stone-200/60" aria-label="Close">
          ✕
        </button>
      </div>

      <div className="space-y-6 px-5 py-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-stone-500">{calendars.length} connected</p>
          <button
            type="button"
            disabled={busy || calendars.length === 0}
            onClick={() => run(syncAllCalendarsAction)}
            className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            {busy ? "Syncing…" : "↻ Sync all now"}
          </button>
        </div>
        <Message state={message} />

        {/* Google */}
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-800">
            <span className="flex h-5 w-5 items-center justify-center rounded bg-white text-xs font-bold text-blue-600 ring-1 ring-stone-200">G</span>
            Google Calendar
          </h3>
          {!google ? (
            <p className="text-xs text-stone-400">Loading your Google calendars…</p>
          ) : !google.ok ? (
            <div className="space-y-2 rounded-xl border border-dashed border-stone-300 p-3 text-xs text-stone-600">
              <p>{google.message}</p>
              {googleSignIn && google.needsSignIn && (
                <a href="/auth/login?next=/planner" className="inline-block rounded-lg bg-white px-3 py-1.5 font-semibold text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50">
                  Sign in with Google again
                </a>
              )}
              {googleSaved.length > 0 && <p className="text-stone-400">{googleSaved.length} Google calendars were connected earlier and keep their last synced events.</p>}
            </div>
          ) : google.calendars.length === 0 ? (
            <p className="text-xs text-stone-500">No Google calendars found on this account.</p>
          ) : (
            <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
              {google.calendars.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: c.color }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm text-stone-800">
                    {c.summary}
                    {c.primary && <span className="ml-1.5 rounded bg-stone-100 px-1 text-[10px] text-stone-500">Primary</span>}
                  </span>
                  <label className="relative inline-flex cursor-pointer items-center">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={c.enabled}
                      disabled={busy}
                      onChange={(e) => run(() => setGoogleCalendarAction(c, e.target.checked), true)}
                      aria-label={`Sync ${c.summary}`}
                    />
                    <span className="h-5 w-9 rounded-full bg-stone-300 transition peer-checked:bg-emerald-600 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500/40" />
                    <span className="absolute left-0.5 h-4 w-4 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
                  </label>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Apple / other */}
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-800">
            <span aria-hidden>📅</span> Apple iCloud &amp; other calendars
          </h3>
          {icsCalendars.length > 0 && (
            <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
              {icsCalendars.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: c.color }} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-stone-800">{c.label}</p>
                    <p className={`truncate text-[11px] ${c.lastError ? "text-amber-700" : "text-stone-400"}`}>
                      {c.lastError ?? `${shortLink(c.externalId)} · ${timeAgo(c.lastSyncedAt)}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => window.confirm(`Remove “${c.label}” and its events from your planner?`) && run(() => removeCalendarAction(c.id))}
                    className="rounded-md px-2 py-1 text-xs text-stone-400 hover:bg-red-50 hover:text-red-600"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form action={addIcs} key={addState?.ok ? addState.message : "add"} className="space-y-2 rounded-xl border border-stone-200 bg-white p-3">
            <div>
              <label className="label" htmlFor="ics-label">Name</label>
              <input id="ics-label" name="label" maxLength={60} placeholder="e.g. Family (iCloud)" className="field" />
            </div>
            <div>
              <label className="label" htmlFor="ics-url">Calendar link</label>
              <input id="ics-url" name="url" required maxLength={1000} placeholder="webcal://p01-caldav.icloud.com/published/…" className="field" />
            </div>
            <SubmitButton pendingLabel="Connecting…" className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
              + Add calendar
            </SubmitButton>
            <Message state={addState} />
          </form>
          <details className="text-xs text-stone-500 [&_summary]:cursor-pointer">
            <summary className="font-medium text-stone-600">How do I get an Apple Calendar link?</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-4">
              <li>On iPhone: Calendar → Calendars → ⓘ next to a calendar → turn on <strong>Public Calendar</strong> → Share Link → Copy.</li>
              <li>On Mac: Calendar → right-click a calendar → Share Calendar → tick <strong>Public Calendar</strong> → copy the link.</li>
              <li>Paste it above. Anyone with this link can see that calendar, so keep it private.</li>
            </ol>
          </details>
        </section>

        <section className="rounded-xl bg-stone-100/70 p-3 text-xs text-stone-600">
          <p className="font-semibold text-stone-700">The other way round</p>
          <p className="mt-1">
            To see this planner inside Apple or Google Calendar, use the private feed address in{" "}
            <a href="/settings#calendar" className="font-medium text-emerald-700 underline">Settings → Calendar</a>, or{" "}
            <a href="/api/calendar/export" className="font-medium text-emerald-700 underline">download a one-time .ics file</a>.
            Synced events aren&apos;t included, so nothing is duplicated.
          </p>
        </section>
      </div>
    </dialog>
  );
}
