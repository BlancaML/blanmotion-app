// The frame around every protected page: left sidebar, slim top bar with alerts + points (see AppShell).
// The "(app)" folder name in brackets groups pages without adding to the URL.

import { AlertsMenu } from "@/components/AlertsMenu";
import { BrowserNotifier } from "@/components/BrowserNotifier";
import { TimeZoneSync } from "@/components/TimeZoneSync";
import { AppShell } from "@/components/AppShell";
import { getAppContext } from "@/lib/app-context";
import { getLevel } from "@/lib/points";
import { getAlerts } from "@/lib/services/alerts";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user, store, today, timeZone } = await getAppContext();
  const [total, settings] = await Promise.all([store.sumPoints(user.id), store.getSettings(user.id)]);
  const { current } = getLevel(total);
  const alerts = await getAlerts(store, user.id, today, settings.alertDaysAhead);
  const pressing = alerts
    .filter((a) => a.urgency !== "later")
    .map((a) => `${a.label}: ${a.item.title}${a.item.startTime ? ` at ${a.item.startTime}` : ""}`);

  return (
    <AppShell
      email={user.email}
      avatarUrl={user.avatarUrl}
      utilities={
        <>
          <AlertsMenu alerts={alerts} enabled={settings.alertInApp} daysAhead={settings.alertDaysAhead} />
          {settings.alertBrowser && <BrowserNotifier today={today} lines={pressing} />}
          <TimeZoneSync serverTimeZone={timeZone ?? null} />
          <span
            className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 tabular-nums shadow-sm"
            title={`Level: ${current.name}`}
          >
            {current.icon} {total} pts
          </span>
        </>
      }
    >
      {children}
    </AppShell>
  );
}
