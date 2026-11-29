// Life, Calendar & Appointments Planner ("/planner").
// The web address remembers your choices, e.g. /planner?month=2026-12&cat=bills&date=2026-12-03

import { QuickAddButton } from "@/components/QuickAddButton";
import { categoryPillHref, plannerFocus } from "@/lib/planner-view";
import { nextEventDate } from "@/lib/services/planner";
import { BookingReturnPrompt } from "@/components/DinnerBooking";
import Link from "next/link";
import { AddPlannerItemForm } from "@/components/AddPlannerItemForm";
import { CalendarSyncButton } from "@/components/CalendarSyncDialog";
import { ConciergePanel } from "@/components/ConciergePanel";
import { getAuthMode } from "@/lib/auth/config";
import { LLM_PROVIDERS, hasServerKey } from "@/lib/integrations/llm";
import { PlannerItemRow } from "@/components/PlannerItemRow";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { CATEGORIES, getCategory, isCategoryId, type CategoryId } from "@/lib/categories";
import {
  addDays,
  formatLong,
  formatMonth,
  formatShort,
  monthGrid,
  shiftMonth,
  relativeDayLabel,
} from "@/lib/dates";
import type { PlannerItem } from "@/lib/data/types";

export const metadata = { title: "Planner · Daily & Life Hub" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function groupByDate(items: PlannerItem[]) {
  const map = new Map<string, PlannerItem[]>();
  for (const item of items) {
    if (!map.has(item.date)) map.set(item.date, []);
    map.get(item.date)!.push(item);
  }
  return [...map.entries()];
}

export default async function PlannerPage({ searchParams }: PageProps<"/planner">) {
  const params = await searchParams;
  const { user, store, today } = await getAppContext();

  const cat: CategoryId | undefined = isCategoryId(one(params.cat)) ? (one(params.cat) as CategoryId) : undefined;
  // A category pill jumps to that category's next event; "All" and plain visits show today.
  const upcoming = cat ? await nextEventDate(store, user.id, cat, today) : null;
  const { selected, year, month } = plannerFocus({
    today,
    category: cat,
    dateParam: one(params.date),
    monthParam: one(params.month),
    nextEventDate: upcoming,
  });
  const category = cat ? getCategory(cat) : null;

  const monthKey = shiftMonth(year, month, 0);
  const prevMonth = shiftMonth(year, month, -1);
  const nextMonth = shiftMonth(year, month, 1);

  // Build links that keep the other filters as they are.
  const href = (changes: Record<string, string | undefined>) => {
    const merged: Record<string, string | undefined> = { month: monthKey, date: selected, cat, ...changes };
    const qs = new URLSearchParams(Object.entries(merged).filter(([, v]) => v) as [string, string][]);
    return `/planner?${qs.toString()}`;
  };

  const weeks = monthGrid(year, month);
  const firstDay = weeks.flat().find(Boolean)!;
  const lastDay = weeks.flat().filter(Boolean).at(-1)!;

  const [monthItems, agenda, dayItems, overdue] = await Promise.all([
    store.listPlannerItems(user.id, { from: firstDay, to: lastDay, category: cat }),
    store.listPlannerItems(user.id, { from: today, to: addDays(today, 30), category: cat }),
    store.listPlannerItems(user.id, { from: selected, to: selected, category: cat }),
    store.listPlannerItems(user.id, { from: addDays(today, -60), to: addDays(today, -1), category: cat, done: false }),
  ]);

  const itemsByDay = new Map(groupByDate(monthItems));
  const [settings, reservations, calendars] = await Promise.all([
    store.getSettings(user.id),
    store.listPlannerItems(user.id, { from: today, to: addDays(today, 60), category: "dinner", done: false }),
    store.listCalendars(user.id),
  ]);
  const ask = one(params.ask)?.slice(0, 500);

  return (
    <>
      <PageHeader title="Life planner" subtitle="Appointments, birthdays, bills, plans and trips — all in one calendar.">
        <CalendarSyncButton
          googleSignIn={getAuthMode() === "supabase"}
          calendars={calendars.map(({ id, kind, externalId, label, color, enabled, lastSyncedAt, lastError }) => ({
            id, kind, externalId, label, color, enabled, lastSyncedAt, lastError,
          }))}
        />
      </PageHeader>

      {/* Category filters: one swipeable row on phones, wrapped on bigger screens */}
      <div className="-mx-4 mb-6 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&>*]:shrink-0">
        <Link
          href={categoryPillHref(undefined)}
          className={`rounded-full border px-3 py-1 text-xs font-medium ${
            !cat ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
          }`}
        >
          All
        </Link>
        {CATEGORIES.map((c) => (
          <Link
            key={c.id}
            href={categoryPillHref(cat === c.id ? undefined : c.id)}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              cat === c.id ? "border-stone-900 bg-stone-900 text-white" : `${c.color} hover:brightness-95`
            }`}
          >
            {c.icon} {c.label}
          </Link>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* Month calendar */}
          <Card
            title={formatMonth(year, month)}
            icon="📅"
            action={
              <div className="flex items-center gap-1 text-sm">
                <Link href={href({ month: prevMonth })} className="rounded-lg px-2 py-1 text-stone-500 hover:bg-stone-100" aria-label="Previous month">
                  ←
                </Link>
                <Link href={href({ month: today.slice(0, 7), date: today })} className="rounded-lg px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100">
                  Today
                </Link>
                <Link href={href({ month: nextMonth })} className="rounded-lg px-2 py-1 text-stone-500 hover:bg-stone-100" aria-label="Next month">
                  →
                </Link>
              </div>
            }
          >
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-stone-400">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <div key={d} className="pb-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {weeks.flat().map((day, i) => {
                if (!day) return <div key={`pad-${i}`} />;
                const items = itemsByDay.get(day) ?? [];
                const isToday = day === today;
                const isSelected = day === selected;
                return (
                  <Link
                    key={day}
                    href={href({ date: day })}
                    scroll={false}
                    className={`flex min-h-[3.25rem] flex-col rounded-lg border p-1 text-left transition sm:min-h-[5.5rem] sm:p-1.5 ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500"
                        : "border-stone-100 hover:border-stone-300 hover:bg-stone-50"
                    }`}
                  >
                    <span
                      className={`mb-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ${
                        isToday ? "bg-emerald-600 text-white" : "text-stone-600"
                      }`}
                    >
                      {Number(day.slice(8))}
                    </span>
                    <div className="hidden space-y-0.5 sm:block">
                      {items.slice(0, 2).map((item) => (
                        <p key={item.id} className={`truncate text-[10px] leading-tight ${item.done ? "text-stone-400 line-through" : "text-stone-600"}`}>
                          {getCategory(item.category).icon} {item.title}
                        </p>
                      ))}
                      {items.length > 2 && <p className="text-[10px] text-stone-400">+{items.length - 2} more</p>}
                    </div>
                    <div className="flex flex-wrap gap-0.5 sm:hidden">
                      {items.slice(0, 4).map((item) => (
                        <span key={item.id} className={`h-1.5 w-1.5 rounded-full ${getCategory(item.category).dot}`} />
                      ))}
                    </div>
                  </Link>
                );
              })}
            </div>
          </Card>

          {/* A category with nothing coming up: say so, and offer to add one. */}
          {category && !upcoming && (
            <section
              aria-live="polite"
              className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-stone-300 bg-white p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-semibold text-stone-800">
                  <span aria-hidden>{category.icon}</span> Nothing set on calendar for {category.label}
                </p>
                <p className="mt-0.5 text-xs text-stone-500">No upcoming {category.label.toLowerCase()} events from today on.</p>
              </div>
              <QuickAddButton targetId="add-event">+ Add {category.label}</QuickAddButton>
            </section>
          )}

          {/* The selected day, right under the calendar (so on phones it appears where you tapped). */}
          <section id="day" aria-live="polite" className="scroll-mt-24 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-800">
                <span aria-hidden>📌</span>
                {formatLong(selected)}
                <span className="font-normal text-stone-400">{relativeDayLabel(selected, today)}</span>
              </h2>
              <span className="text-xs text-stone-400">
                {dayItems.length} {dayItems.length === 1 ? "item" : "items"}
              </span>
            </div>
            {dayItems.length === 0 ? (
              <EmptyState>Nothing on this day{cat ? " in this category" : ""}.</EmptyState>
            ) : (
              <ul className="divide-y divide-stone-100">
                {dayItems.map((item) => (
                  <PlannerItemRow key={item.id} item={item} showDelete />
                ))}
              </ul>
            )}
            {/* key: a fresh form (with the right date) every time you pick another day */}
            <details key={`${selected}-${cat ?? "all"}`} id="add-event" className="group mt-3 rounded-xl border border-dashed border-stone-300 [&_summary]:cursor-pointer">
              <summary className="list-none px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50/50 [&::-webkit-details-marker]:hidden">
                + Add event on {formatShort(selected)}
              </summary>
              <div className="border-t border-stone-200 p-3">
                <AddPlannerItemForm defaultDate={selected} defaultCategory={cat} />
              </div>
            </details>
          </section>

          {/* Upcoming agenda */}
          <Card title="Next 30 days" icon="🧾">
            {agenda.length === 0 ? (
              <EmptyState>Nothing coming up{cat ? " in this category" : ""}.</EmptyState>
            ) : (
              <div className="space-y-4">
                {groupByDate(agenda).map(([date, items]) => (
                  <div key={date}>
                    <h3 className="mb-1 flex items-baseline gap-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">
                      {formatShort(date)}
                      <span className="font-normal tracking-normal text-stone-400 normal-case">{relativeDayLabel(date, today)}</span>
                    </h3>
                    <ul className="divide-y divide-stone-100">
                      {items.map((item) => (
                        <PlannerItemRow key={item.id} item={item} showDelete />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <div id="concierge" className="scroll-mt-24">
            <Card title="AI restaurant concierge" icon="🤖">
              <ConciergePanel
                provider={settings.llmProvider}
                // Only yes/no about keys is sent to the browser, never the key itself.
                providers={LLM_PROVIDERS.map((p) => ({
                  id: p.id,
                  shortLabel: p.shortLabel,
                  hasServerKey: hasServerKey(p.id),
                }))}
                initialRequest={ask}
              />
            </Card>
          </div>

          <Card title="Restaurant reservations" icon="🍽️">
            <BookingReturnPrompt pendingIds={reservations.filter((r) => r.bookingStatus === "pending").map((r) => r.id)} />
            {reservations.length === 0 ? (
              <EmptyState>No lunch or dinner plans yet. Ask the concierge above!</EmptyState>
            ) : (
              <ul className="divide-y divide-stone-100">
                {reservations.slice(0, 5).map((item) => (
                  <PlannerItemRow key={item.id} item={item} showDelete />
                ))}
              </ul>
            )}
          </Card>


          {overdue.length > 0 && (
            <Card title="Earlier & not done" icon="⏰">
              <ul className="divide-y divide-stone-100">
                {overdue.map((item) => (
                  <PlannerItemRow key={item.id} item={item} showDelete />
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
