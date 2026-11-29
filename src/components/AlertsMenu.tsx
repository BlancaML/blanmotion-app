// The 🔔 alerts menu in the header. Built on the server; the open/close uses the
// browser's built-in <details> element, so it needs no JavaScript.

import Link from "next/link";
import { getCategory } from "@/lib/categories";
import { formatShort } from "@/lib/dates";
import type { Alert } from "@/lib/services/alerts";

const URGENCY_STYLE: Record<Alert["urgency"], string> = {
  overdue: "bg-red-100 text-red-700",
  today: "bg-amber-100 text-amber-800",
  soon: "bg-sky-100 text-sky-800",
  later: "bg-stone-100 text-stone-600",
};

export function AlertsMenu({ alerts, enabled, daysAhead }: { alerts: Alert[]; enabled: boolean; daysAhead: number }) {
  const urgent = alerts.filter((a) => a.urgency === "overdue" || a.urgency === "today").length;
  const count = enabled ? alerts.length : 0;

  return (
    <details className="group relative">
      <summary
        className="relative flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-full text-base hover:bg-stone-200/70 [&::-webkit-details-marker]:hidden"
        aria-label={enabled ? `Alerts: ${alerts.length}` : "Alerts (off)"}
      >
        <span aria-hidden className={enabled ? "" : "opacity-40 grayscale"}>🔔</span>
        {count > 0 && (
          <span
            className={`absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white tabular-nums ${
              urgent > 0 ? "bg-red-500" : "bg-emerald-600"
            }`}
          >
            {count}
          </span>
        )}
      </summary>

      <div className="absolute right-0 z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-stone-200 bg-white p-3 shadow-lg">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-semibold text-stone-800">Reminders · next {daysAhead} days</p>
          <Link href="/settings#alerts" className="text-xs text-stone-500 hover:text-stone-800">Settings</Link>
        </div>
        {!enabled ? (
          <p className="rounded-lg bg-stone-50 p-3 text-sm text-stone-500">
            In-app alerts are off. <Link href="/settings#alerts" className="underline">Turn them on</Link>.
          </p>
        ) : alerts.length === 0 ? (
          <p className="rounded-lg bg-stone-50 p-3 text-sm text-stone-500">Nothing coming up. Enjoy! 🌿</p>
        ) : (
          <ul className="max-h-80 divide-y divide-stone-100 overflow-y-auto">
            {alerts.map(({ item, urgency, label }) => (
              <li key={item.id}>
                <Link href={`/planner?date=${item.date}`} className="flex items-start gap-2 rounded-lg px-1 py-2 hover:bg-stone-50">
                  <span aria-hidden className="pt-0.5">{getCategory(item.category).icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-stone-800">{item.title}</span>
                    <span className="block text-xs text-stone-500">
                      {formatShort(item.date)}
                      {item.startTime ? ` · ${item.startTime}` : ""}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${URGENCY_STYLE[urgency]}`}>{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
