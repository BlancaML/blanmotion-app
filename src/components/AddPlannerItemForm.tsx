"use client";

// The planner form, used both to add an item and to edit one.

import { useActionState } from "react";
import { createPlannerItemAction, updatePlannerItemAction, type FormState } from "@/app/(app)/actions";
import { CATEGORIES } from "@/lib/categories";
import type { PlannerItem } from "@/lib/data/types";
import { SubmitButton } from "./SubmitButton";

export function PlannerItemForm({
  item,
  defaultDate,
  defaultCategory,
}: {
  item?: PlannerItem;
  defaultDate: string;
  defaultCategory?: string;
}) {
  const editing = Boolean(item);
  const [state, formAction] = useActionState<FormState, FormData>(
    editing ? updatePlannerItemAction : createPlannerItemAction,
    null,
  );

  return (
    <form action={formAction} key={`${defaultDate}-${state?.ok ? state.message : "form"}`} className="space-y-3">
      {item && <input type="hidden" name="id" value={item.id} />}
      <div>
        <label className="label" htmlFor="item-title">What</label>
        <input id="item-title" name="title" required maxLength={100} placeholder="e.g. Dinner with Ana" defaultValue={item?.title} className="field" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="label" htmlFor="item-category">Category</label>
          <select id="item-category" name="category" className="field" defaultValue={item?.category ?? defaultCategory ?? "personal"}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className="label" htmlFor="item-date">Date</label>
          <input id="item-date" name="date" type="date" required defaultValue={item?.date ?? defaultDate} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="item-start">Start</label>
          <input id="item-start" name="startTime" type="time" defaultValue={item?.startTime ?? ""} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="item-end">End</label>
          <input id="item-end" name="endTime" type="time" defaultValue={item?.endTime ?? ""} className="field" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="item-location">Where (optional)</label>
        <input id="item-location" name="location" maxLength={100} defaultValue={item?.location ?? ""} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="item-notes">Notes (optional)</label>
        <textarea id="item-notes" name="notes" rows={editing ? 4 : 2} maxLength={500} defaultValue={item?.notes ?? ""} className="field" />
      </div>

      {state && (
        <p role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
          {state.message}
        </p>
      )}

      <SubmitButton
        pendingLabel={editing ? "Saving…" : "Adding…"}
        className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
      >
        {editing ? "Save changes" : "Add to planner"}
      </SubmitButton>
    </form>
  );
}

export const AddPlannerItemForm = (props: { defaultDate: string; defaultCategory?: string }) => <PlannerItemForm {...props} />;
