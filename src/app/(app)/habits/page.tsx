// Daily Habits & Routines ("/habits").
// On phones the page is split into tabs (Today's Habits · All Habits · + New Habit);
// on big screens everything shows side by side.

import { AddHabitForm } from "@/components/AddHabitForm";
import { HabitDayLegend, HabitRow } from "@/components/HabitRow";
import { MobileSection, MobileSections } from "@/components/MobileSections";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { formatLong, formatShort } from "@/lib/dates";
import { getHabitViews } from "@/lib/services/habits";
import { getPointsSummary } from "@/lib/services/dashboard";

export const metadata = { title: "Habits · Daily & Life Hub" };

const LEGEND = "Green = done · grey = missed · outlined = not scheduled. Streaks skip unscheduled days.";

export default async function HabitsPage() {
  const { user, store, today } = await getAppContext();
  const [habits, points] = await Promise.all([
    getHabitViews(store, user.id, today),
    getPointsSummary(store, user.id, today),
  ]);
  const due = habits.filter((h) => h.dueToday);

  return (
    <>
      <PageHeader title="Habits & routines" subtitle={`Check off what you've done · ${formatLong(today)}`} />

      <MobileSections
        tabs={[
          { id: "today", label: "Today's Habits" },
          { id: "all", label: "All Habits" },
          { id: "new", label: "+ New Habit" },
        ]}
      >
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Phones only: just what's due today. */}
          <MobileSection id="today" mobileOnly>
            <Card title={`Due today · ${due.filter((h) => h.doneToday).length}/${due.length}`} icon="☀️">
              {due.length === 0 ? (
                <EmptyState>No habits scheduled today. Enjoy the rest!</EmptyState>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {due.map((h) => (
                    <HabitRow key={h.id} habit={h} actions={false} />
                  ))}
                </ul>
              )}
            </Card>
          </MobileSection>

          <MobileSection id="all" className="lg:col-span-2">
            <Card title="Your habits" icon="✅" action={<HabitDayLegend />}>
              {habits.length === 0 ? (
                <EmptyState>No habits yet. Add one with “+ New Habit”.</EmptyState>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {habits.map((h) => (
                    <HabitRow key={h.id} habit={h} />
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-stone-400">{LEGEND}</p>
            </Card>
          </MobileSection>

          <MobileSection id="new" className="space-y-6">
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
          </MobileSection>
        </div>
      </MobileSections>
    </>
  );
}
