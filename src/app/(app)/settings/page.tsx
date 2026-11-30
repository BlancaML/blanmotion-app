// Settings ("/settings"): AI provider, alerts and calendar sync.

import Link from "next/link";
import { headers } from "next/headers";
import { AiSettingsForm, AlertSettingsForm, CopyButton } from "@/components/SettingsClient";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { getCalendarSync } from "@/lib/integrations/calendar";
import { LLM_PROVIDERS, hasServerKey } from "@/lib/integrations/llm";
import { ALERT_DAY_OPTIONS } from "@/lib/services/alerts";
import { disableCalendarFeedAction, resetCalendarFeedAction } from "./actions";

export const metadata = { title: "Settings · Daily & Life Hub" };

export default async function SettingsPage() {
  const { user, store } = await getAppContext();
  const settings = await store.getSettings(user.id);

  // Build the feed address from the address you used to open the app (e.g. localhost:3000).
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const protocol = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  const feedPath = settings.calendarToken ? `/api/calendar/feed/${settings.calendarToken}` : null;
  const feedUrl = feedPath ? `${protocol}://${host}${feedPath}` : null;
  const isLocal = /^(localhost|127\.|\[::1\])/.test(host);

  const providers = LLM_PROVIDERS.map((p) => ({
    id: p.id,
    label: p.label,
    description: p.description,
    keyEnvVar: p.keyEnvVar,
    defaultModel: p.defaultModel,
    keyHelpUrl: p.keyHelpUrl,
    hasServerKey: hasServerKey(p.id),
  }));

  return (
    <>
      <PageHeader title="Settings" subtitle="AI concierge, reminders and calendar sync." />
      <div className="space-y-6">
        <section id="ai" className="scroll-mt-24">
          <Card title="AI concierge" icon="🤖">
            <p className="mb-4 text-sm text-stone-500">
              Choose which AI finds restaurants and writes recipes. Whatever you pick, nothing is booked, sent or added to your
              planner until you press a button yourself.
            </p>
            <AiSettingsForm current={settings.llmProvider} providers={providers} />
          </Card>
        </section>

        <section id="alerts" className="scroll-mt-24">
          <Card
            title="Alerts"
            icon="🔔"
            action={
              <Link href="/settings/digest" className="text-xs font-medium text-emerald-700 hover:underline">
                Preview email digest →
              </Link>
            }
          >
            <p className="mb-4 text-sm text-stone-500">Reminders cover bills, appointments, reservations, birthdays, concerts and trips.</p>
            <AlertSettingsForm settings={settings} dayOptions={ALERT_DAY_OPTIONS} />
          </Card>
        </section>

        <section id="calendar" className="scroll-mt-24">
          <Card title="Calendar export & sync" icon="📆">
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-2 text-sm text-stone-600">
                <h3 className="font-medium text-stone-800">1. Download once</h3>
                <p>
                  A file with your planner (last 3 months and next 12). Double-click it to open in Apple Calendar, or import it in
                  Google Calendar (Settings → Import &amp; export).
                </p>
                <a href="/api/calendar/export" className="inline-block rounded-xl bg-stone-900 px-4 py-2 font-medium text-white hover:bg-stone-700">
                  ⬇️ Download .ics
                </a>
              </div>

              <div className="space-y-2 text-sm text-stone-600">
                <h3 className="font-medium text-stone-800">2. Subscribe (stays up to date)</h3>
                <p>Your calendar app checks this private address every hour. Anyone with the address can read your planner, so keep it secret.</p>
                {feedUrl ? (
                  <>
                    <div className="flex items-center gap-2">
                      <input readOnly value={feedUrl} aria-label="Calendar feed address" className="field font-mono text-xs" />
                      <CopyButton text={feedUrl} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={feedUrl.replace(/^https?:/, "webcal:")}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                      >
                        📅 Add to Apple Calendar
                      </a>
                      <form action={resetCalendarFeedAction}>
                        <SubmitButton
                          confirm="Make a new address? The old one will stop working in any calendar that uses it."
                          className="rounded-lg px-3 py-1.5 text-xs text-stone-500 hover:bg-stone-100"
                        >
                          New address
                        </SubmitButton>
                      </form>
                      <form action={disableCalendarFeedAction}>
                        <SubmitButton className="rounded-lg px-3 py-1.5 text-xs text-red-600 hover:bg-red-50">Turn off</SubmitButton>
                      </form>
                    </div>
                    <p className="text-xs text-stone-500">
                      Google Calendar: Other calendars → “+” → From URL → paste the address.
                      {isLocal && " Google's servers can't reach your computer, so that works once the app is online (Phase 2). Apple Calendar on this Mac works now."}
                    </p>
                  </>
                ) : (
                  <form action={resetCalendarFeedAction}>
                    <SubmitButton className="rounded-xl bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700">
                      Create my feed address
                    </SubmitButton>
                  </form>
                )}
              </div>
            </div>
            <p className="mt-4 text-xs text-stone-400">
              Method: {getCalendarSync().label}. Bills and birthdays get a reminder at 9:00 the day before; timed appointments 2 hours before.
            </p>
          </Card>

          <Card title="Add to your phone" icon="📱">
            <p className="text-sm text-stone-600">Open this app from your home screen, full screen like a real app, with the 🌿 icon.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
                <p className="mb-1 font-semibold">iPhone (Safari)</p>
                <ol className="list-decimal space-y-0.5 pl-4 text-xs text-stone-600">
                  <li>Tap the Share button (square with an arrow).</li>
                  <li>Choose <strong>Add to Home Screen</strong>.</li>
                  <li>Tap <strong>Add</strong>.</li>
                </ol>
              </div>
              <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-700">
                <p className="mb-1 font-semibold">Android (Chrome)</p>
                <ol className="list-decimal space-y-0.5 pl-4 text-xs text-stone-600">
                  <li>Tap the ⋮ menu.</li>
                  <li>Choose <strong>Install app</strong> (or Add to Home screen).</li>
                  <li>Tap <strong>Install</strong>.</li>
                </ol>
              </div>
            </div>
            <p className="mt-3 text-xs text-stone-400">Works once the app is online at its own address (not on localhost). No internet? You&apos;ll see a friendly offline page instead of an error.</p>
          </Card>
        </section>
      </div>
    </>
  );
}
