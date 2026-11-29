// Daily Habits & Routines ("/habits").

import Link from "next/link";
import { AddHabitForm } from "@/components/AddHabitForm";
import { HabitCheck } from "@/components/HabitCheck";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { WEEKDAY_LETTERS, formatLong, formatShort, weekdayOf } from "@/lib/dates";
import { getHabitViews } from "@/lib/services/habits";
import { getPointsSummary } from "@/lib/services/dashboard";
import { archiveHabitAction } from "../actions";

export const metadata = { title: "Habits · Daily & Life Hub" };

function scheduleLabel(days: string) {
  if (days === "0123456") return "Every day";
  if (days === "12345") return "Weekdays";
  if (days === "06") return "Weekends";
  const order = ["1", "2", "3", "4", "5", "6", "0"];
  const names: Record<string, string> = { "0": "Sun", "1": "Mon", "2": "Tue", "3": "Wed", "4": "Thu", "5": "Fri", "6": "Sat" };
  return order.filter((d) => days.includes(d)).map((d) => names[d]).join(", ");
}

export default async function HabitsPage() {
  const { user, store, today } = await getAppContext();
  const [habits, points] = await Promise.all([
    getHabitViews(store, user.id, today),
    getPointsSummary(store, user.id, today),
  ]);

  return (
    <>
      <PageHeader title="Habits & routines" subtitle={`Check off what you've done — ${formatLong(today)}`} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Your habits" icon="✅" className="lg:col-span-2">
          {habits.length === 0 ? (
            <EmptyState>No habits yet — add one on the right.</EmptyState>
          ) : (
            <ul className="divide-y divide-stone-100">
              {habits.map((h) => (
                <li key={h.id} className="group flex flex-wrap items-center gap-3 py-3 sm:flex-nowrap">
                  <HabitCheck habitId={h.id} done={h.doneToday} label={h.name} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-stone-800">
                      <span>
                        {h.icon} {h.name}
                      </span>
                      {!h.dueToday && (
                        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-normal text-stone-500">
                          Not scheduled today
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-stone-500">
                      {h.target && <>{h.target} · </>}
                      {scheduleLabel(h.daysOfWeek)} · +{h.points} pts
                    </p>
                  </div>

                  {/* Last 7 days */}
                  <div className="flex items-center gap-1" aria-label="Last 7 days">
                    {h.last7.map((d) => (
                      <div key={d.date} className="flex flex-col items-center gap-0.5" title={`${formatShort(d.date)}: ${d.done ? "done" : d.due ? "missed" : "not scheduled"}`}>
                        <span className="text-[9px] text-stone-400">{WEEKDAY_LETTERS[weekdayOf(d.date)]}</span>
                        <span
                          className={`h-3.5 w-3.5 rounded ${
                            d.done ? "bg-emerald-500" : d.due ? "bg-stone-200" : "bg-stone-100 ring-1 ring-stone-200 ring-inset"
                          }`}
                        />
                      </div>
                    ))}
                  </div>

                  <div className="w-14 text-right text-sm font-semibold text-orange-600 tabular-nums" title="Current streak">
                    {h.streak > 0 ? `🔥 ${h.streak}` : <span className="text-stone-300">—</span>}
                  </div>

                  <div className="flex items-center sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                    <Link
                      href={`/habits/${h.id}/edit`}
                      className="rounded-md px-2 py-1 text-xs text-stone-500 hover:bg-stone-100 hover:text-stone-800"
                    >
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
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-stone-400">
            Green squares = done. Grey = missed. Outlined = not scheduled that day. Streaks skip unscheduled days.
          </p>
        </Card>

        <div className="space-y-6">
          <Card title="Add a custom habit" icon="➕">
            <AddHabitForm />
          </Card>

          <Card title="Recent points" icon="⭐">
            {points.recent.length === 0 ? (
              <EmptyState>Complete a habit to earn your first points.</EmptyState>
            ) : (
              <ul className="space-y-1.5">
                {points.recent.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-stone-700">{p.description}</span>
                    <span className="shrink-0 text-xs text-stone-400">{formatShort(p.date)}</span>
                    <span className="w-10 shrink-0 text-right font-semibold text-emerald-700 tabular-nums">+{p.points}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
