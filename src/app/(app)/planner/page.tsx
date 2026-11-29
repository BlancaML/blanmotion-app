// Life, Calendar & Appointments Planner ("/planner").
// The web address remembers your choices, e.g. /planner?month=2026-12&cat=bills&date=2026-12-03

import Link from "next/link";
import { AddPlannerItemForm } from "@/components/AddPlannerItemForm";
import { ConciergePanel } from "@/components/ConciergePanel";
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
  isValidISODate,
  monthGrid,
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
  const selected = isValidISODate(one(params.date)) ? one(params.date)! : today;
  const monthParam = one(params.month);
  const [year, month] = (monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : selected.slice(0, 7))
    .split("-")
    .map(Number);

  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const prevMonth = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
  const nextMonth = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;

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
  const [settings, reservations] = await Promise.all([
    store.getSettings(user.id),
    store.listPlannerItems(user.id, { from: today, to: addDays(today, 60), category: "dinner", done: false }),
  ]);
  const ask = one(params.ask)?.slice(0, 500);

  return (
    <>
      <PageHeader title="Life planner" subtitle="Appointments, birthdays, bills, plans and trips — all in one calendar.">
        <div className="flex flex-wrap gap-2 text-sm">
          {/* A plain <a> (not <Link>) so the browser downloads the file. */}
          <a href="/api/calendar/export" className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-50">
            ⬇️ Export .ics
          </a>
          <Link href="/settings#calendar" className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-50">
            🔗 Sync with Apple / Google Calendar
          </Link>
        </div>
      </PageHeader>

      {/* Category filters */}
      <div className="mb-6 flex flex-wrap gap-1.5">
        <Link
          href={href({ cat: undefined })}
          className={`rounded-full border px-3 py-1 text-xs font-medium ${
            !cat ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
          }`}
        >
          All
        </Link>
        {CATEGORIES.map((c) => (
          <Link
            key={c.id}
            href={href({ cat: cat === c.id ? undefined : c.id })}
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
                    className={`flex min-h-[4.5rem] flex-col rounded-lg border p-1.5 text-left transition sm:min-h-[5.5rem] ${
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
            <Card title="AI dinner concierge" icon="🤖">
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

          <Card title="Upcoming reservations" icon="🍽️">
            {reservations.length === 0 ? (
              <EmptyState>No dinner plans yet. Ask the concierge above!</EmptyState>
            ) : (
              <ul className="divide-y divide-stone-100">
                {reservations.slice(0, 5).map((item) => (
                  <PlannerItemRow key={item.id} item={item} showDelete />
                ))}
              </ul>
            )}
          </Card>

          <Card title={selected === today ? "Today" : formatLong(selected)} icon="📌">
            {dayItems.length === 0 ? (
              <EmptyState>Nothing on this day{cat ? " in this category" : ""}.</EmptyState>
            ) : (
              <ul className="divide-y divide-stone-100">
                {dayItems.map((item) => (
                  <PlannerItemRow key={item.id} item={item} showDelete />
                ))}
              </ul>
            )}
          </Card>

          <Card title="Add to planner" icon="➕">
            <AddPlannerItemForm defaultDate={selected} defaultCategory={cat} />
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
