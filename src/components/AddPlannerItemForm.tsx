"use client";

// The "Add to planner" form.

import { useActionState } from "react";
import { createPlannerItemAction, type FormState } from "@/app/(app)/actions";
import { CATEGORIES } from "@/lib/categories";
import { SubmitButton } from "./SubmitButton";

export function AddPlannerItemForm({ defaultDate, defaultCategory }: { defaultDate: string; defaultCategory?: string }) {
  const [state, formAction] = useActionState<FormState, FormData>(createPlannerItemAction, null);

  return (
    <form action={formAction} key={`${defaultDate}-${state?.ok ? state.message : "form"}`} className="space-y-3">
      <div>
        <label className="label" htmlFor="item-title">What</label>
        <input id="item-title" name="title" required maxLength={100} placeholder="e.g. Dinner with Ana" className="field" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="label" htmlFor="item-category">Category</label>
          <select id="item-category" name="category" className="field" defaultValue={defaultCategory ?? "personal"}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className="label" htmlFor="item-date">Date</label>
          <input id="item-date" name="date" type="date" required defaultValue={defaultDate} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="item-start">Start</label>
          <input id="item-start" name="startTime" type="time" className="field" />
        </div>
        <div>
          <label className="label" htmlFor="item-end">End</label>
          <input id="item-end" name="endTime" type="time" className="field" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="item-location">Where (optional)</label>
        <input id="item-location" name="location" maxLength={100} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="item-notes">Notes (optional)</label>
        <textarea id="item-notes" name="notes" rows={2} maxLength={500} className="field" />
      </div>

      {state && (
        <p role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
          {state.message}
        </p>
      )}

      <SubmitButton
        pendingLabel="Adding…"
        className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
      >
        Add to planner
      </SubmitButton>
    </form>
  );
}
