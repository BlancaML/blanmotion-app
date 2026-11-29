// Reminders for the 🔔 alerts menu, browser notifications and the email digest.

import type { CategoryId } from "../categories";
import { addDays, daysBetween, formatShort, relativeDayLabel, type ISODate } from "../dates";
import type { DataStore, PlannerItem, UserSettings } from "../data/types";

/** The kinds of planner items worth a reminder. */
export const ALERT_CATEGORIES: CategoryId[] = ["bills", "medical", "personal", "dinner", "birthday", "concert", "trip"];

export const ALERT_DAY_OPTIONS = [1, 3, 7, 14];

export type Alert = {
  item: PlannerItem;
  urgency: "overdue" | "today" | "soon" | "later";
  label: string; // "Overdue", "Today", "Tomorrow", "In 5 days"
};

export async function getAlerts(store: DataStore, userId: string, today: ISODate, daysAhead: number): Promise<Alert[]> {
  const [upcoming, overdueBills] = await Promise.all([
    store.listPlannerItems(userId, { from: today, to: addDays(today, daysAhead), done: false }),
    // Unpaid bills from the last two weeks stay on the list until you tick them off.
    store.listPlannerItems(userId, { from: addDays(today, -14), to: addDays(today, -1), category: "bills", done: false }),
  ]);

  const toAlert = (item: PlannerItem): Alert => {
    const days = daysBetween(today, item.date);
    if (days < 0) return { item, urgency: "overdue", label: "Overdue" };
    if (days === 0) return { item, urgency: "today", label: "Today" };
    return { item, urgency: days <= 2 ? "soon" : "later", label: relativeDayLabel(item.date, today) || formatShort(item.date) };
  };

  return [...overdueBills, ...upcoming.filter((i) => ALERT_CATEGORIES.includes(i.category))].map(toAlert);
}

/** What a daily email would look like. In Phase 1 we only show a preview; nothing is sent. */
export function buildEmailDigest(alerts: Alert[], opts: { email: string; today: ISODate; settings: UserSettings }) {
  const subject =
    alerts.length === 0
      ? `Daily & Life Hub: nothing due in the next ${opts.settings.alertDaysAhead} days`
      : `Daily & Life Hub: ${alerts.length} reminder${alerts.length === 1 ? "" : "s"} for ${formatShort(opts.today)}`;

  const groups: { title: string; items: Alert[] }[] = [
    { title: "⚠️ Overdue", items: alerts.filter((a) => a.urgency === "overdue") },
    { title: "📌 Today", items: alerts.filter((a) => a.urgency === "today") },
    { title: "⏭️ Coming up", items: alerts.filter((a) => a.urgency === "soon" || a.urgency === "later") },
  ].filter((g) => g.items.length > 0);

  const lines = [
    `To: ${opts.email}`,
    `Subject: ${subject}`,
    "",
    "Good morning! Here's what's coming up:",
    "",
    ...groups.flatMap((g) => [
      g.title,
      ...g.items.map(
        (a) =>
          `  • ${formatShort(a.item.date)}${a.item.startTime ? ` ${a.item.startTime}` : ""} — ${a.item.title}${
            a.item.location ? ` (${a.item.location})` : ""
          }`,
      ),
      "",
    ]),
    ...(groups.length === 0 ? ["Nothing to remind you about. Enjoy your day! 🌿", ""] : []),
    "Change these emails in Settings → Alerts.",
  ];
  return { subject, text: lines.join("\n") };
}
