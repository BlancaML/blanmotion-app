// Daily Habits & Routines ("/habits"), with monthly 📈 Insights (?m=YYYY-MM picks the month).
// On phones the page is split into tabs (Today's Habits · All Habits · Insights · + New Habit);
// on big screens everything shows side by side.

import { AddHabitForm } from "@/components/AddHabitForm";
import { HabitInsights } from "@/components/HabitInsights";
import { HabitDayLegend, HabitRow } from "@/components/HabitRow";
import { MobileSection, MobileSections } from "@/components/MobileSections";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { formatLong, formatShort, parseMonthParam } from "@/lib/dates";
import { habitInsights, monthRange } from "@/lib/insights";
import { getHabitViews } from "@/lib/services/habits";
import { getPointsSummary } from "@/lib/services/dashboard";

export const metadata = { title: "Habits · Daily & Life Hub" };

export default async function HabitsPage({ searchParams }: PageProps<"/habits">) {
  const { m } = await searchParams;
  const { user, store, today } = await getAppContext();
  // The insights month can't be in the future.
  const asked = parseMonthParam(typeof m === "string" ? m : undefined, today);
  const askedKey = `${asked.year}-${String(asked.month).padStart(2, "0")}`;
  const { year, month } = askedKey > today.slice(0, 7) ? parseMonthParam(undefined, today) : asked;
  const range = monthRange(year, month);

  const [habits, points, logs, favorites, wishlist] = await Promise.all([
    getHabitViews(store, user.id, today),
    getPointsSummary(store, user.id, today),
    store.listHabitLogs(user.id, range),
    store.listPlaces(user.id, { status: "favorite" }),
    store.listPlaces(user.id, { status: "wishlist" }),
  ]);
  const insights = habitInsights({ habits, logs, year, month, today });
  const countries = new Set(favorites.map((p) => p.country?.toLowerCase()).filter(Boolean)).size;
  const due = habits.filter((h) => h.dueToday);

  return (
    <>
      <PageHeader title="Habits & routines" subtitle={`Check off what you've done · ${formatLong(today)}`} />

      <MobileSections
        tabs={[
          { id: "today", label: "Today's Habits" },
          { id: "all", label: "All Habits" },
          { id: "insights", label: "Insights" },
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
              <p className="mt-3 text-xs text-stone-400">Streaks (⚡) count scheduled days in a row; days off never break them.</p>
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

          <MobileSection id="insights" className="lg:col-span-3">
            <div id="insights" className="scroll-mt-20">
              <Card title="Insights" icon="📈">
                <HabitInsights
                  insights={insights}
                  year={year}
                  month={month}
                  isCurrentMonth={`${year}-${String(month).padStart(2, "0")}` === today.slice(0, 7)}
                  places={{ favorites: favorites.length, countries, wishlist: wishlist.length }}
                />
              </Card>
            </div>
          </MobileSection>
        </div>
      </MobileSections>
    </>
  );
}
