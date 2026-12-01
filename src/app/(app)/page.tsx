// The Today dashboard (home page, "/").

import Link from "next/link";
import { HabitCheck } from "@/components/HabitCheck";
import { MobileSection, MobileSections } from "@/components/MobileSections";
import { PlannerItemRow } from "@/components/PlannerItemRow";
import { Card, CategoryBadge, EmptyState, PageHeader, ProgressBar, StatTile } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { hourIn } from "@/lib/timezone";
import { formatLong, formatShort, relativeDayLabel } from "@/lib/dates";
import { MOODS, getComingUp, getPointsSummary, isMood, pickQuote } from "@/lib/services/dashboard";
import { getHabitViews } from "@/lib/services/habits";
import { PERFECT_DAY_BONUS } from "@/lib/points";

/** How many "Coming up" lines to show before "+N more". */
const COMING_UP_LIMIT = 8;

function greeting(timeZone: string | undefined) {
  const hour = hourIn(timeZone);
  if (hour < 12) return "Good morning";
  if (hour < 19) return "Good afternoon";
  return "Good evening";
}

export default async function TodayPage({ searchParams }: PageProps<"/">) {
  const { mood: moodParam } = await searchParams;
  const mood = isMood(moodParam) ? moodParam : undefined;
  const { user, store, today, timeZone } = await getAppContext();

  const [habits, schedule, reminders, points, quotes] = await Promise.all([
    getHabitViews(store, user.id, today),
    store.listPlannerItems(user.id, { from: today, to: today }),
    getComingUp(store, user.id, today, 14),
    getPointsSummary(store, user.id, today),
    store.listQuotes(),
  ]);

  const due = habits.filter((h) => h.dueToday);
  const doneCount = due.filter((h) => h.doneToday).length;
  const bestStreak = habits.reduce((best, h) => (h.streak > best.streak ? h : best), habits[0]);
  const quote = pickQuote(quotes, today, mood);
  const { level } = points;

  return (
    <>
      <PageHeader title={`${greeting(timeZone)}, ${user.name}`} subtitle={formatLong(today)} />

      {/* Top stats */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Habits today"
          value={`${doneCount} / ${due.length}`}
          hint={<ProgressBar value={due.length ? doneCount / due.length : 0} className="mt-2" />}
        />
        <StatTile label="Points today" value={`+${points.today}`} hint={`${points.thisWeek} this week`} />
        <StatTile
          label="Best streak"
          value={bestStreak && bestStreak.streak > 0 ? `⚡ ${bestStreak.streak}` : "—"}
          hint={bestStreak && bestStreak.streak > 0 ? `${bestStreak.icon} ${bestStreak.name}` : "Start one today"}
        />
        <StatTile
          label="Level"
          value={`${level.current.icon} ${level.current.name}`}
          hint={
            level.next ? (
              <>
                <ProgressBar value={level.progress} className="mt-2" />
                <span className="mt-1 block">
                  {level.next.minPoints - points.total} pts to {level.next.icon} {level.next.name}
                </span>
              </>
            ) : (
              "Top level reached!"
            )
          }
        />
      </div>

      <MobileSections
        tabs={[
          { id: "habits", label: "Habits" },
          { id: "schedule", label: "Schedule" },
          { id: "more", label: "Coming up" },
        ]}
      >
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: habits and schedule */}
        <div className="space-y-6 lg:col-span-2">
          <MobileSection id="habits">
          <Card
            title="Due today"
            icon="✅"
            action={
              <Link href="/habits" className="text-xs font-medium text-emerald-700 hover:underline">
                All habits →
              </Link>
            }
          >
            {due.length === 0 ? (
              <EmptyState>No habits scheduled today. Enjoy the rest!</EmptyState>
            ) : (
              <>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {due.map((h) => (
                    <li
                      key={h.id}
                      className={`flex items-center gap-3 rounded-xl border p-3 ${
                        h.doneToday ? "border-emerald-200 bg-emerald-50/60" : "border-stone-200"
                      }`}
                    >
                      <HabitCheck habitId={h.id} done={h.doneToday} label={h.name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-stone-800">
                          {h.icon} {h.name}
                        </p>
                        <p className="truncate text-xs text-stone-500">
                          {h.target ?? "Daily"} · +{h.points} pts
                          {h.streak > 0 && <> · ⚡ {h.streak}</>}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-stone-500">
                  {doneCount === due.length
                    ? `🌟 Perfect day! You earned the +${PERFECT_DAY_BONUS} bonus.`
                    : `Finish all ${due.length} for a +${PERFECT_DAY_BONUS} perfect-day bonus.`}
                </p>
              </>
            )}
          </Card>

          </MobileSection>

          <MobileSection id="schedule">
          <Card
            title="Today's schedule"
            icon="🗓️"
            action={
              <Link href={`/planner?date=${today}`} className="text-xs font-medium text-emerald-700 hover:underline">
                Open planner →
              </Link>
            }
          >
            {schedule.length === 0 ? (
              <EmptyState>Nothing planned today.</EmptyState>
            ) : (
              <ul className="divide-y divide-stone-100">
                {schedule.map((item) => (
                  <PlannerItemRow key={item.id} item={item} />
                ))}
              </ul>
            )}
          </Card>
          </MobileSection>
        </div>

        {/* Right: quote, reminders, rewards */}
        <MobileSection id="more" className="space-y-6">
          <Card title="Thought for today" icon="💬">
            {quote && (
              <blockquote>
                <p className="text-lg leading-snug font-medium text-stone-800">“{quote.text}”</p>
                <footer className="mt-2 text-sm text-stone-500">— {quote.author}</footer>
              </blockquote>
            )}
            <p className="mt-4 mb-2 text-xs text-stone-500">How are you feeling?</p>
            <div className="flex flex-wrap gap-1.5">
              {MOODS.map((m) => (
                <Link
                  key={m.id}
                  href={mood === m.id ? "/" : `/?mood=${m.id}`}
                  scroll={false}
                  className={`rounded-full border px-2.5 py-1 text-xs transition ${
                    mood === m.id
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-stone-200 text-stone-600 hover:border-stone-300 hover:bg-stone-50"
                  }`}
                >
                  {m.icon} {m.label}
                </Link>
              ))}
            </div>
          </Card>

          <Card
            title="Coming up"
            icon="🔔"
            action={
              <Link href="/planner" className="text-xs font-medium text-emerald-700 hover:underline">
                Planner →
              </Link>
            }
          >
            {reminders.length === 0 ? (
              <EmptyState>Nothing on your calendar for the next two weeks.</EmptyState>
            ) : (
              <ul className="space-y-2.5">
                {reminders.slice(0, COMING_UP_LIMIT).map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-stone-800">{r.title}</p>
                      <div className="mt-0.5">
                        <CategoryBadge category={r.category} />
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-semibold text-stone-700">{relativeDayLabel(r.date, today)}</p>
                      <p className="text-[11px] text-stone-400">
                        {formatShort(r.date)}
                        {r.untilDate ? ` → ${formatShort(r.untilDate)}` : r.startTime ? ` · ${r.startTime}` : ""}
                      </p>
                    </div>
                  </li>
                ))}
                {reminders.length > COMING_UP_LIMIT && (
                  <li className="text-xs text-stone-500">
                    <Link href="/planner" className="hover:underline">
                      +{reminders.length - COMING_UP_LIMIT} more in the next two weeks
                    </Link>
                  </li>
                )}
              </ul>
            )}
          </Card>

          <Card title="Rewards" icon="🎁">
            <p className="mb-3 text-sm text-stone-600">
              <span className="font-semibold text-stone-900 tabular-nums">{points.total}</span> lifetime points
            </p>
            <ul className="space-y-2">
              {points.rewards.map((r) => (
                <li key={r.name} className="flex items-center justify-between text-sm">
                  <span className={r.unlocked ? "text-stone-800" : "text-stone-400"}>
                    {r.icon} {r.name}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                      r.unlocked ? "bg-emerald-100 text-emerald-800" : "bg-stone-100 text-stone-500"
                    }`}
                  >
                    {r.unlocked ? "Unlocked" : `${r.cost} pts`}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </MobileSection>
      </div>
      </MobileSections>
    </>
  );
}
