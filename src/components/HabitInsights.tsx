// "📈 Insights" on the Habits page: one month at a glance.
//  • three headline numbers (done this month, perfect days, longest streak)
//  • a month calendar shaded by how much of each day's habits you did (one green scale: light → dark)
//  • a bar per habit, and a bar per weekday (your best day is highlighted)
//  • a one-line Places summary
// Every mark has a hover tooltip (title), and the exact numbers are always written next to the bars.

import Link from "next/link";
import { WEEKDAY_LETTERS, formatMonth, formatShort, monthGrid, shiftMonth, type ISODate } from "@/lib/dates";
import { WEEKDAY_NAMES, percent, type DayStat, type MonthInsights } from "@/lib/insights";

type Props = {
  insights: MonthInsights;
  year: number;
  month: number;
  isCurrentMonth: boolean;
  places: { favorites: number; countries: number; wishlist: number };
};

/** Sequential single-hue steps (emerald), matching the day boxes: missed = empty box, day off = nothing. */
function dayCell(s: DayStat | undefined) {
  if (!s || s.future) return { cls: "text-stone-300", label: "not yet" };
  if (s.due === 0) return { cls: "text-stone-300", label: "nothing scheduled" };
  const r = s.done / s.due;
  const label = `${s.done} of ${s.due} habits done`;
  if (r === 0) return { cls: "border border-stone-300 bg-white text-stone-500", label };
  if (r < 0.5) return { cls: "bg-emerald-100 text-emerald-900", label };
  if (r < 1) return { cls: "bg-emerald-300 text-emerald-950", label };
  return { cls: "bg-emerald-600 font-semibold text-white", label: `${label} · perfect day` };
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-stone-200 p-3">
      <p className="text-[11px] font-medium tracking-wide text-stone-400 uppercase">{label}</p>
      <p className="mt-1 text-xl font-semibold text-stone-900 tabular-nums">{value}</p>
      {hint && <p className="truncate text-xs text-stone-500">{hint}</p>}
    </div>
  );
}

export function HabitInsights({ insights: ins, year, month, isCurrentMonth, places }: Props) {
  const byDate = new Map(ins.days.map((d) => [d.date, d]));
  const weeks = monthGrid(year, month);
  const nav = "rounded-lg px-2 py-1 text-sm text-stone-500 hover:bg-stone-100 hover:text-stone-900";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/habits?m=${shiftMonth(year, month, -1)}#insights`} scroll={false} className={nav} aria-label="Previous month">
          ←
        </Link>
        <p className="text-sm font-semibold text-stone-800">{formatMonth(year, month)}</p>
        {isCurrentMonth ? (
          <span className={`${nav} invisible`} aria-hidden>→</span>
        ) : (
          <Link href={`/habits?m=${shiftMonth(year, month, 1)}#insights`} scroll={false} className={nav} aria-label="Next month">
            →
          </Link>
        )}
      </div>

      {ins.overall.scheduled === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-200 p-4 text-center text-sm text-stone-400">
          No habits were scheduled this month yet. Tick a few off and your insights will appear here.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Done" value={percent(ins.overall.rate)} hint={`${ins.overall.done} of ${ins.overall.scheduled}`} />
            <Stat label="Perfect days" value={String(ins.perfectDays)} hint="every habit done" />
            <Stat
              label="Best streak"
              value={ins.topStreak && ins.topStreak.longestStreak > 0 ? `⚡ ${ins.topStreak.longestStreak}` : "—"}
              hint={ins.topStreak && ins.topStreak.longestStreak > 0 ? `${ins.topStreak.habit.icon} ${ins.topStreak.habit.name}` : undefined}
            />
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {/* Month calendar */}
            <figure>
              <figcaption className="mb-2 text-xs font-medium text-stone-500">Each day</figcaption>
              <div className="grid max-w-xs grid-cols-7 gap-1 text-center" role="grid" aria-label={`Habits done each day in ${formatMonth(year, month)}`}>
                {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                  <span key={i} className="text-[10px] text-stone-400" aria-hidden>{d}</span>
                ))}
                {weeks.flat().map((date, i) => {
                  if (!date) return <span key={`pad-${i}`} />;
                  const cell = dayCell(byDate.get(date));
                  return (
                    <span
                      key={date}
                      title={`${formatShort(date as ISODate)}: ${cell.label}`}
                      aria-label={`${formatShort(date as ISODate)}: ${cell.label}`}
                      className={`flex aspect-square items-center justify-center rounded-md text-[11px] tabular-nums ${cell.cls}`}
                    >
                      {Number(date.slice(8))}
                    </span>
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500" aria-hidden>
                <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded border border-stone-300 bg-white" />None</span>
                <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-emerald-100" />Some</span>
                <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-emerald-300" />Most</span>
                <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-emerald-600" />All</span>
              </div>
            </figure>

            {/* Weekdays: bars on a true 0–100% scale (not stretched to the best day) */}
            <figure>
              <figcaption className="mb-2 text-xs font-medium text-stone-500">
                By weekday
                {ins.best && (
                  <span className="text-stone-700">
                    {" "}· best: <strong>{WEEKDAY_NAMES[ins.best.weekday]}</strong> ({percent(ins.best.rate)})
                  </span>
                )}
              </figcaption>
              <div className="flex h-32 items-end gap-2 border-b border-stone-200 pb-px">
                {ins.weekdays.map((w) => {
                  const isBest = ins.best?.weekday === w.weekday;
                  const label = w.rate === null ? `${WEEKDAY_NAMES[w.weekday]}: nothing scheduled` : `${WEEKDAY_NAMES[w.weekday]}: ${w.done} of ${w.due} (${percent(w.rate)})`;
                  return (
                    <div key={w.weekday} className="group flex h-full flex-1 flex-col items-center justify-end" title={label} aria-label={label}>
                      <span className="mb-1 text-[10px] text-stone-500 tabular-nums opacity-0 group-hover:opacity-100">{percent(w.rate)}</span>
                      <span
                        className={`w-full max-w-7 rounded-t ${isBest ? "bg-emerald-600" : "bg-emerald-300"}`}
                        style={{ height: `${Math.max((w.rate ?? 0) * 100, w.rate ? 4 : 0)}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-1 flex gap-2" aria-hidden>
                {ins.weekdays.map((w) => (
                  <span key={w.weekday} className="flex-1 text-center text-[10px] text-stone-400">{WEEKDAY_LETTERS[w.weekday]}</span>
                ))}
              </div>
            </figure>
          </div>

          {/* Per habit */}
          <figure>
            <figcaption className="mb-2 text-xs font-medium text-stone-500">Each habit</figcaption>
            <ul className="space-y-2">
              {ins.habits.map((h) => (
                <li key={h.habit.id} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,12rem)_1fr_auto]">
                  <span className="truncate text-stone-700">{h.habit.icon} {h.habit.name}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-stone-100" title={`${h.done} of ${h.scheduled} scheduled days`}>
                    <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${(h.rate ?? 0) * 100}%` }} />
                  </span>
                  <span className="w-24 text-right text-xs text-stone-500 tabular-nums">
                    {h.scheduled ? `${h.done}/${h.scheduled} · ${percent(h.rate)}` : "not scheduled"}
                  </span>
                </li>
              ))}
            </ul>
          </figure>
        </>
      )}

      <p className="rounded-xl bg-stone-50 px-3 py-2 text-sm text-stone-600">
        🌍 You&apos;ve loved <strong>{places.favorites}</strong> {places.favorites === 1 ? "place" : "places"} in{" "}
        <strong>{places.countries}</strong> {places.countries === 1 ? "country" : "countries"} · ✨ <strong>{places.wishlist}</strong> on your{" "}
        <Link href="/places?view=wishlist" className="font-medium text-emerald-700 hover:underline">wishlist</Link>.
      </p>
    </div>
  );
}
