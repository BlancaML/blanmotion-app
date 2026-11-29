// One habit, as a 2-row card that works on any screen width:
//   row 1: check circle · icon + full title · 🔥 streak
//   row 2: goal · schedule · points, the last 7 days (M T W T F S S), Edit / Archive

import Link from "next/link";
import { archiveHabitAction } from "@/app/(app)/actions";
import { WEEKDAY_LETTERS, formatShort, weekdayOf } from "@/lib/dates";
import type { HabitView } from "@/lib/services/habits";
import { HabitCheck } from "./HabitCheck";
import { SubmitButton } from "./SubmitButton";

export function scheduleLabel(days: string) {
  if (days === "0123456") return "Every day";
  if (days === "12345") return "Weekdays";
  if (days === "06") return "Weekends";
  const order = ["1", "2", "3", "4", "5", "6", "0"];
  const names: Record<string, string> = { "0": "Sun", "1": "Mon", "2": "Tue", "3": "Wed", "4": "Thu", "5": "Fri", "6": "Sat" };
  return order.filter((d) => days.includes(d)).map((d) => names[d]).join(", ");
}

export function HabitRow({ habit: h, actions = true }: { habit: HabitView; actions?: boolean }) {
  return (
    <li className="py-3.5">
      <div className="flex items-center gap-3">
        <HabitCheck habitId={h.id} done={h.doneToday} label={h.name} />
        <p className="min-w-0 flex-1 text-sm font-semibold text-stone-800">
          <span aria-hidden>{h.icon}</span> {h.name}
          {!h.dueToday && (
            <span className="ml-2 inline-block rounded-full bg-stone-100 px-2 py-0.5 align-middle text-[11px] font-normal text-stone-500">
              Not today
            </span>
          )}
        </p>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
            h.streak > 0 ? "bg-orange-50 text-orange-600 ring-1 ring-orange-200" : "text-stone-300"
          }`}
          title="Current streak"
        >
          {h.streak > 0 ? `🔥 ${h.streak}` : "—"}
        </span>
      </div>

      <div className="mt-2 space-y-2 pl-12 sm:flex sm:items-center sm:gap-4 sm:space-y-0">
        <p className="text-xs text-stone-500 sm:flex-1">
          {h.target && <>{h.target} · </>}
          {scheduleLabel(h.daysOfWeek)} · <span className="font-medium text-emerald-700">+{h.points} pts</span>
        </p>

        {/* Last 7 days: spread across the card on phones, compact on bigger screens. */}
        <ol className="grid grid-cols-7 gap-1 sm:flex sm:gap-1" aria-label="Last 7 days">
          {h.last7.map((d) => {
            const status = d.done ? "done" : d.due ? "missed" : "not scheduled";
            return (
              <li key={d.date} className="flex flex-col items-center gap-0.5" title={`${formatShort(d.date)}: ${status}`}>
                <span className="text-[10px] text-stone-400" aria-hidden>{WEEKDAY_LETTERS[weekdayOf(d.date)]}</span>
                <span
                  className={`h-5 w-full rounded-md sm:h-3.5 sm:w-3.5 sm:rounded ${
                    d.done ? "bg-emerald-500" : d.due ? "bg-stone-200" : "bg-stone-100 ring-1 ring-stone-200 ring-inset"
                  }`}
                />
                <span className="sr-only">{`${formatShort(d.date)}: ${status}`}</span>
              </li>
            );
          })}
        </ol>

        {actions && (
          <div className="flex items-center justify-end gap-1">
            <Link href={`/habits/${h.id}/edit`} className="rounded-md px-2 py-1 text-xs text-stone-500 hover:bg-stone-100 hover:text-stone-800">
              Edit
            </Link>
            <form action={archiveHabitAction}>
              <input type="hidden" name="habitId" value={h.id} />
              <SubmitButton
                title={`Archive ${h.name} (keeps its history and points)`}
                className="rounded-md px-2 py-1 text-xs text-stone-400 hover:bg-stone-100 hover:text-stone-700"
              >
                Archive
              </SubmitButton>
            </form>
          </div>
        )}
      </div>
    </li>
  );
}
