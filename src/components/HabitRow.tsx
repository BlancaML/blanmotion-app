// One habit, as a 2-row card that works on any screen width:
//   row 1: check circle · icon + full title · ⚡ streak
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

type DayStatus = "done" | "todo" | "missed" | "off";

/** done = solid green · todo (today, not yet) = dashed green · missed = empty box · off (not scheduled) = a small dot. */
function dayStatus(d: { done: boolean; due: boolean }, isToday: boolean): DayStatus {
  if (d.done) return "done";
  if (!d.due) return "off";
  return isToday ? "todo" : "missed";
}

const DAY_STYLE: Record<DayStatus, string> = {
  done: "rounded-md bg-emerald-500 sm:rounded",
  todo: "rounded-md border-2 border-dashed border-emerald-400 bg-white sm:rounded",
  missed: "rounded-md border border-stone-300 bg-white sm:rounded",
  off: "",
};

const DAY_LABEL: Record<DayStatus, string> = {
  done: "done",
  todo: "to do today",
  missed: "missed",
  off: "not scheduled",
};

/** The key for the little day boxes (shown once above the list). */
export function HabitDayLegend() {
  const item = (status: DayStatus, label: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span className={`flex h-3 w-3 items-center justify-center ${DAY_STYLE[status]}`}>
        {status === "off" && <span className="h-1 w-1 rounded-full bg-stone-300" />}
      </span>
      {label}
    </span>
  );
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500" aria-hidden>
      {item("done", "Done")}
      {item("todo", "To do today")}
      {item("missed", "Missed")}
      {item("off", "Day off")}
    </p>
  );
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
            h.streak > 0 ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200" : "text-stone-300"
          }`}
          title={h.streak > 0 ? `${h.streak}-day streak: done ${h.streak} scheduled ${h.streak === 1 ? "day" : "days"} in a row` : "No streak yet"}
        >
          {h.streak > 0 ? `⚡ ${h.streak}` : "—"}
        </span>
      </div>

      <div className="mt-2 space-y-2 pl-12 sm:flex sm:items-center sm:gap-4 sm:space-y-0">
        <p className="text-xs text-stone-500 sm:flex-1">
          {h.target && <>{h.target} · </>}
          {scheduleLabel(h.daysOfWeek)} · <span className="font-medium text-emerald-700">+{h.points} pts</span>
        </p>

        {/* Last 7 days: spread across the card on phones, compact on bigger screens. */}
        <ol className="grid grid-cols-7 gap-1 sm:flex sm:gap-1" aria-label="Last 7 days">
          {h.last7.map((d, i) => {
            const isToday = i === h.last7.length - 1;
            const status = dayStatus(d, isToday);
            return (
              <li key={d.date} className="flex flex-col items-center gap-0.5" title={`${formatShort(d.date)}: ${DAY_LABEL[status]}`}>
                <span className={`text-[10px] ${d.due ? "text-stone-500" : "text-stone-300"}`} aria-hidden>{WEEKDAY_LETTERS[weekdayOf(d.date)]}</span>
                <span className={`flex h-5 w-full items-center justify-center sm:h-3.5 sm:w-3.5 ${DAY_STYLE[status]}`}>
                  {status === "off" && <span className="h-1 w-1 rounded-full bg-stone-300" aria-hidden />}
                </span>
                <span className="sr-only">{`${formatShort(d.date)}: ${DAY_LABEL[status]}`}</span>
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
