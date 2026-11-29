"use client";

// The habit form, used both to add a habit and to edit one.
// It shows the server's reply ("Added…" or an error).

import { useActionState } from "react";
import { createHabitAction, updateHabitAction, type FormState } from "@/app/(app)/actions";
import type { Habit } from "@/lib/data/types";
import { SubmitButton } from "./SubmitButton";

const DAYS = [
  { value: "1", label: "Mon" },
  { value: "2", label: "Tue" },
  { value: "3", label: "Wed" },
  { value: "4", label: "Thu" },
  { value: "5", label: "Fri" },
  { value: "6", label: "Sat" },
  { value: "0", label: "Sun" },
];

const ICONS = ["✅", "📚", "💪", "🚶", "💧", "🧘", "💼", "🪴", "🐕", "🏃", "🥗", "📝", "🎨", "🛏️", "📵", "🌞", "💊", "🧹", "🎸"];
const POINTS = [5, 10, 15, 20, 25];

export function HabitForm({ habit }: { habit?: Habit }) {
  const editing = Boolean(habit);
  const [state, formAction] = useActionState<FormState, FormData>(editing ? updateHabitAction : createHabitAction, null);
  const icons = habit && !ICONS.includes(habit.icon) ? [habit.icon, ...ICONS] : ICONS;
  const points = habit && !POINTS.includes(habit.points) ? [...POINTS, habit.points].sort((a, b) => a - b) : POINTS;

  return (
    <form
      action={formAction}
      // Clear the "add" form after a success by giving it a fresh "key".
      key={state?.ok ? state.message : "form"}
      className="space-y-3"
    >
      {habit && <input type="hidden" name="habitId" value={habit.id} />}
      <div>
        <label className="label" htmlFor="habit-name">Name</label>
        <input id="habit-name" name="name" required maxLength={60} placeholder="e.g. Stretch" defaultValue={habit?.name} className="field" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="habit-icon">Icon</label>
          <select id="habit-icon" name="icon" className="field" defaultValue={habit?.icon ?? "✅"}>
            {icons.map((i) => (
              <option key={i} value={i}>{i}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="habit-points">Points</label>
          <select id="habit-points" name="points" className="field" defaultValue={String(habit?.points ?? 10)}>
            {points.map((p) => (
              <option key={p} value={p}>{p} pts</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="habit-target">Goal (optional)</label>
        <input id="habit-target" name="target" maxLength={60} placeholder="e.g. 10 minutes" defaultValue={habit?.target ?? ""} className="field" />
      </div>
      <fieldset>
        <legend className="label">Days</legend>
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map((d) => (
            <label
              key={d.value}
              className="cursor-pointer rounded-full border border-stone-300 px-2.5 py-1 text-xs text-stone-600 has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-600 has-[:checked]:text-white"
            >
              <input
                type="checkbox"
                name="days"
                value={d.value}
                defaultChecked={habit ? habit.daysOfWeek.includes(d.value) : true}
                className="sr-only"
              />
              {d.label}
            </label>
          ))}
        </div>
      </fieldset>
      {editing && (
        <p className="text-xs text-stone-500">Points you&apos;ve already earned keep their value. New check-offs use the new points.</p>
      )}

      {state && (
        <p role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
          {state.message}
        </p>
      )}

      <SubmitButton
        pendingLabel={editing ? "Saving…" : "Adding…"}
        className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
      >
        {editing ? "Save changes" : "Add habit"}
      </SubmitButton>
    </form>
  );
}

export const AddHabitForm = () => <HabitForm />;
