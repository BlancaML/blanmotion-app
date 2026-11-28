// A habit row's round check button. Clicking it toggles done / not done.

import { toggleHabitAction } from "@/app/(app)/actions";
import { SubmitButton } from "./SubmitButton";

export function HabitCheck({ habitId, done, label }: { habitId: number; done: boolean; label: string }) {
  return (
    <form action={toggleHabitAction}>
      <input type="hidden" name="habitId" value={habitId} />
      <input type="hidden" name="done" value={String(!done)} />
      <SubmitButton
        title={done ? `Mark “${label}” as not done` : `Mark “${label}” as done`}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-base font-bold ${
          done
            ? "border-emerald-500 bg-emerald-500 text-white hover:bg-emerald-600"
            : "border-stone-300 bg-white text-transparent hover:border-emerald-400 hover:text-emerald-300"
        }`}
      >
        ✓<span className="sr-only">{done ? "Done" : "Not done"}</span>
      </SubmitButton>
    </form>
  );
}
