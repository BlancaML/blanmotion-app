"use client";

// The "New trip" form, and a trip's 🎒 packing checklist (ticks show instantly; the server saves in the background).

import { useActionState, useOptimistic, useState, useTransition } from "react";
import {
  addPackingItemAction,
  addTripToPlannerAction,
  createTripAction,
  deletePackingItemAction,
  removeTripFromPlannerAction,
  setPackedAction,
  suggestPackingAction,
  updateTripAction,
} from "@/app/(app)/trips/actions";
import type { FormState } from "@/app/(app)/action-helpers";
import type { Trip, TripItem } from "@/lib/data/types";
import { readBrowserKey } from "@/lib/integrations/llm/browser-key";
import { TRIP_KINDS, type TripKind } from "@/lib/packing";
import { SubmitButton } from "./SubmitButton";

export function NewTripForm({ today }: { today: string }) {
  const [state, create] = useActionState<FormState, FormData>(createTripAction, null);
  const [start, setStart] = useState("");
  return (
    <form action={create} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-medium text-stone-500">
          City or area
          <input name="city" required maxLength={60} placeholder="e.g. Edinburgh" className="field mt-1" />
        </label>
        <label className="block text-xs font-medium text-stone-500">
          Country
          <input name="country" maxLength={60} placeholder="e.g. Scotland" className="field mt-1" />
        </label>
        <label className="block text-xs font-medium text-stone-500">
          First day
          <input type="date" name="startDate" required min={today} value={start} onChange={(e) => setStart(e.target.value)} className="field mt-1" />
        </label>
        <label className="block text-xs font-medium text-stone-500">
          Last day
          <input type="date" name="endDate" min={start || today} className="field mt-1" />
        </label>
      </div>
      <label className="block text-xs font-medium text-stone-500">
        Name (optional)
        <input name="name" maxLength={80} placeholder="e.g. Edinburgh long weekend" className="field mt-1" />
      </label>
      <SubmitButton pendingLabel="Creating…" className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
        ✈️ Create trip
      </SubmitButton>
      <p className="text-xs text-stone-400">You&apos;ll get a starter packing list you can change. Plans and places in that city show up on the trip automatically.</p>
      {state && !state.ok && <p className="text-sm text-red-600">{state.message}</p>}
    </form>
  );
}

type Change = { type: "toggle"; id: number; packed: boolean } | { type: "remove"; id: number };

export function PackingList({ tripId, items }: { tripId: number; items: TripItem[] }) {
  const [, startTransition] = useTransition();
  const [shown, apply] = useOptimistic(items, (list: TripItem[], c: Change) =>
    c.type === "remove" ? list.filter((i) => i.id !== c.id) : list.map((i) => (i.id === c.id ? { ...i, packed: c.packed } : i)),
  );
  const [state, add] = useActionState<FormState, FormData>(addPackingItemAction, null);
  const packed = shown.filter((i) => i.packed).length;

  const toggle = (item: TripItem) =>
    startTransition(async () => {
      apply({ type: "toggle", id: item.id, packed: !item.packed });
      await setPackedAction(item.id, !item.packed);
    });
  const remove = (item: TripItem) =>
    startTransition(async () => {
      apply({ type: "remove", id: item.id });
      await deletePackingItemAction(item.id);
    });

  return (
    <div className="space-y-3">
      {shown.length > 0 && (
        <div className="flex items-center gap-3">
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
            <span className="block h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(packed / shown.length) * 100}%` }} />
          </span>
          <span className="text-xs text-stone-500 tabular-nums">{packed}/{shown.length} packed</span>
        </div>
      )}
      <ul className="divide-y divide-stone-100">
        {shown.map((item) => (
          <li key={item.id} className="group flex items-center gap-3 py-1.5">
            <button
              type="button"
              onClick={() => toggle(item)}
              aria-pressed={item.packed}
              aria-label={`${item.packed ? "Unpack" : "Pack"} ${item.text}`}
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 text-[11px] font-bold ${
                item.packed ? "border-emerald-500 bg-emerald-500 text-white" : "border-stone-300 text-transparent hover:border-emerald-400"
              }`}
            >
              ✓
            </button>
            <span className={`flex-1 text-sm ${item.packed ? "text-stone-400 line-through" : "text-stone-800"}`}>{item.text}</span>
            <button
              type="button"
              onClick={() => remove(item)}
              aria-label={`Remove ${item.text}`}
              className="rounded-md px-1.5 text-stone-300 hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <form action={add} key={state?.ok ? state.message : "add"} className="flex gap-2">
        <input type="hidden" name="tripId" value={tripId} />
        <input name="text" maxLength={80} placeholder="Add something to pack" aria-label="Add something to pack" className="field !py-1.5 text-sm" />
        <SubmitButton pendingLabel="…" className="shrink-0 rounded-xl bg-stone-900 px-3 text-sm font-medium text-white hover:bg-stone-700">
          Add
        </SubmitButton>
      </form>
      {state && !state.ok && <p className="text-xs text-red-600">{state.message}</p>}
    </div>
  );
}

/** "✏️ Edit trip": change the name, place, dates or notes (Planner days move with the dates). */
export function EditTripPanel({ trip, startOpen = false }: { trip: Trip; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [state, save] = useActionState<FormState, FormData>(updateTripAction, null);
  const [start, setStart] = useState(trip.startDate);
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50"
      >
        ✏️ Edit trip
      </button>
      {state?.ok && !open && <span role="status" className="ml-2 text-xs text-emerald-700">{state.message}</span>}
      {open && (
        <form
          action={save}
          className="mt-3 space-y-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
        >
          <input type="hidden" name="id" value={trip.id} />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-stone-500">
              Name
              <input name="name" defaultValue={trip.name} maxLength={80} className="field mt-1" />
            </label>
            <label className="block text-xs font-medium text-stone-500">
              City or area
              <input name="city" defaultValue={trip.city} required maxLength={60} className="field mt-1" />
            </label>
            <label className="block text-xs font-medium text-stone-500">
              Country
              <input name="country" defaultValue={trip.country ?? ""} maxLength={60} className="field mt-1" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs font-medium text-stone-500">
                First day
                <input type="date" name="startDate" required value={start} onChange={(e) => setStart(e.target.value)} className="field mt-1" />
              </label>
              <label className="block text-xs font-medium text-stone-500">
                Last day
                <input type="date" name="endDate" defaultValue={trip.endDate} min={start} className="field mt-1" />
              </label>
            </div>
          </div>
          <label className="block text-xs font-medium text-stone-500">
            Notes (optional)
            <textarea name="notes" defaultValue={trip.notes ?? ""} maxLength={1000} rows={2} placeholder="e.g. Viva on Friday at 10:00, hotel near campus" className="field mt-1" />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <SubmitButton pendingLabel="Saving…" className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
              Save changes
            </SubmitButton>
            <button type="button" onClick={() => setOpen(false)} className="rounded-xl px-3 py-2 text-sm text-stone-500 hover:bg-stone-100">
              Close
            </button>
            {state && <span role="status" className={`text-xs ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</span>}
          </div>
        </form>
      )}
    </div>
  );
}

/** Tentative until you're sure: add the trip's days to the Planner (or take them out again). */
export function TripPlannerSwitch({ tripId, inPlanner, days }: { tripId: number; inPlanner: number; days: number }) {
  const [addState, add] = useActionState<FormState, FormData>(addTripToPlannerAction, null);
  const [removeState, remove] = useActionState<FormState, FormData>(removeTripFromPlannerAction, null);
  const state = addState ?? removeState;
  const all = inPlanner >= days;
  return (
    <div className={`rounded-2xl p-4 ring-1 ${inPlanner ? "bg-emerald-50/60 ring-emerald-200" : "bg-amber-50/60 ring-amber-200"}`}>
      <p className="text-sm font-semibold text-stone-800">{inPlanner ? (all ? "✓ In your Planner" : `✓ ${inPlanner} of ${days} days in your Planner`) : "🕓 Not in your Planner yet"}</p>
      <p className="mt-0.5 text-xs text-stone-600">
        {inPlanner
          ? "If you change the dates, the Planner days move too. Deleting the trip takes them out."
          : "Keep it here while it's tentative. Add it once it's confirmed: one ✈️ Trips event per day."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {!all && (
          <form action={add}>
            <input type="hidden" name="id" value={tripId} />
            <SubmitButton pendingLabel="Adding…" className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
              📅 {inPlanner ? "Add the missing days" : "Add to Planner"}
            </SubmitButton>
          </form>
        )}
        {inPlanner > 0 && (
          <form action={remove}>
            <input type="hidden" name="id" value={tripId} />
            <SubmitButton pendingLabel="Removing…" className="rounded-lg px-3 py-1.5 text-xs font-medium text-stone-600 ring-1 ring-stone-200 hover:bg-white">
              Take out of Planner
            </SubmitButton>
          </form>
        )}
      </div>
      {state && <p role="status" className={`mt-2 text-xs ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
    </div>
  );
}

/** "✨ Suggest items": pick what kind of trip it is; adds what's missing (and, optionally, AI ideas for the place). */
export function PackingSuggest({ tripId, kinds, weather, provider }: { tripId: number; kinds: TripKind[]; weather: string; provider: string }) {
  const [chosen, setChosen] = useState<TripKind[]>(kinds);
  const [state, suggest, pending] = useActionState<FormState, FormData>(suggestPackingAction, null);
  const hasAi = provider !== "demo";
  const toggle = (k: TripKind) => setChosen((c) => (c.includes(k) ? c.filter((x) => x !== k) : [...c, k]));
  return (
    <form
      action={(form) => {
        const key = hasAi ? readBrowserKey(provider) : null;
        if (key) form.set("browserKey", key);
        suggest(form);
      }}
      className="space-y-2 rounded-xl bg-stone-50 p-3"
    >
      <input type="hidden" name="tripId" value={tripId} />
      <p className="text-xs text-stone-600">{weather}. What kind of trip is it?</p>
      <div className="flex flex-wrap gap-1.5">
        {TRIP_KINDS.map((k) => {
          const on = chosen.includes(k.id);
          return (
            <label
              key={k.id}
              className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium ${
                on ? "border-emerald-600 bg-emerald-600 text-white" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
              }`}
            >
              <input type="checkbox" name="kind" value={k.id} checked={on} onChange={() => toggle(k.id)} className="sr-only" />
              {k.icon} {k.label}
            </label>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        <SubmitButton name="useAi" value="0" pendingLabel="Adding…" className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-700">
          ✨ Suggest items
        </SubmitButton>
        {hasAi && (
          <SubmitButton name="useAi" value="1" pendingLabel="Asking the AI… (about 15 s)" className="rounded-lg bg-terracotta-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-terracotta-700">
            🤖 + Ideas for this place
          </SubmitButton>
        )}
      </div>
      {!pending && state && <p role="status" className={`text-xs ${state.ok ? "text-emerald-700" : "text-red-600"}`}>{state.message}</p>}
    </form>
  );
}
