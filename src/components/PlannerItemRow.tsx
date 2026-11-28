// One calendar item: check box, time, title, category, location and notes.

import { deletePlannerItemAction, togglePlannerItemAction } from "@/app/(app)/actions";
import type { PlannerItem } from "@/lib/data/types";
import { PLANNER_ITEM_POINTS } from "@/lib/points";
import { CategoryBadge } from "./ui";
import { SubmitButton } from "./SubmitButton";

export function PlannerItemRow({ item, showDelete = false }: { item: PlannerItem; showDelete?: boolean }) {
  const time = item.startTime ? `${item.startTime}${item.endTime ? `–${item.endTime}` : ""}` : "Any time";
  return (
    <li className="group flex items-start gap-3 py-2.5">
      <form action={togglePlannerItemAction} className="pt-0.5">
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="done" value={String(!item.done)} />
        <SubmitButton
          title={item.done ? "Mark as not done" : `Mark as done (+${PLANNER_ITEM_POINTS} pts)`}
          className={`flex h-5 w-5 items-center justify-center rounded-md border-2 text-[11px] font-bold ${
            item.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-stone-300 bg-white text-transparent hover:border-emerald-400"
          }`}
        >
          ✓
        </SubmitButton>
      </form>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`text-sm font-medium ${item.done ? "text-stone-400 line-through" : "text-stone-800"}`}>{item.title}</span>
          <CategoryBadge category={item.category} />
        </div>
        <p className="mt-0.5 text-xs text-stone-500">
          <span className="tabular-nums">{time}</span>
          {item.location && <> · 📍 {item.location}</>}
        </p>
        {item.notes && <p className="mt-0.5 text-xs text-stone-400">{item.notes}</p>}
      </div>
      {showDelete && (
        <form action={deletePlannerItemAction}>
          <input type="hidden" name="id" value={item.id} />
          <SubmitButton
            title="Delete"
            className="rounded-md px-2 py-1 text-xs text-stone-400 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-600 focus:opacity-100"
          >
            Delete
          </SubmitButton>
        </form>
      )}
    </li>
  );
}
