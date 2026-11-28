"use client";

// The "Add a habit" form. It shows the server's reply ("Added…" or an error).

import { useActionState } from "react";
import { createHabitAction, type FormState } from "@/app/(app)/actions";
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

const ICONS = ["✅", "🧘", "🏃", "🥗", "📝", "🎨", "🛏️", "📵", "🌞", "💊", "🧹", "🎸"];

export function AddHabitForm() {
  const [state, formAction] = useActionState<FormState, FormData>(createHabitAction, null);

  return (
    <form
      action={formAction}
      // Clear the form after a successful add by giving it a fresh "key".
      key={state?.ok ? state.message : "form"}
      className="space-y-3"
    >
      <div>
        <label className="label" htmlFor="habit-name">Name</label>
        <input id="habit-name" name="name" required maxLength={60} placeholder="e.g. Stretch" className="field" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="habit-icon">Icon</label>
          <select id="habit-icon" name="icon" className="field" defaultValue="✅">
            {ICONS.map((i) => (
              <option key={i} value={i}>{i}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="habit-points">Points</label>
          <select id="habit-points" name="points" className="field" defaultValue="10">
            {[5, 10, 15, 20, 25].map((p) => (
              <option key={p} value={p}>{p} pts</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="habit-target">Goal (optional)</label>
        <input id="habit-target" name="target" maxLength={60} placeholder="e.g. 10 minutes" className="field" />
      </div>
      <fieldset>
        <legend className="label">Days</legend>
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map((d) => (
            <label
              key={d.value}
              className="cursor-pointer rounded-full border border-stone-300 px-2.5 py-1 text-xs text-stone-600 has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-600 has-[:checked]:text-white"
            >
              <input type="checkbox" name="days" value={d.value} defaultChecked className="sr-only" />
              {d.label}
            </label>
          ))}
        </div>
      </fieldset>

      {state && (
        <p role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
          {state.message}
        </p>
      )}

      <SubmitButton
        pendingLabel="Adding…"
        className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
      >
        Add habit
      </SubmitButton>
    </form>
  );
}
