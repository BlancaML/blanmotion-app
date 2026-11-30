// Trips ("/trips"): your upcoming and past trips, and a form to start a new one.

import Link from "next/link";
import { NewTripForm } from "@/components/TripForms";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { formatShort } from "@/lib/dates";
import { FeatureNotReadyError, type Trip } from "@/lib/data/types";
import { formatLocation } from "@/lib/geo";
import { splitTrips, timingLabel, tripDays, tripTiming } from "@/lib/trips";

export const metadata = { title: "Trips · Daily & Life Hub" };

export default async function TripsPage() {
  const { user, store, today } = await getAppContext();
  let trips: Trip[] = [];
  let notReady: string | null = null;
  try {
    trips = await store.listTrips(user.id);
  } catch (error) {
    if (!(error instanceof FeatureNotReadyError)) throw error;
    notReady = error.message;
  }
  const { upcoming, past } = splitTrips(trips, today);

  return (
    <>
      <PageHeader title="Trips" subtitle="Dates, plans, places and a packing list for every trip." />

      {notReady ? (
        <Card title="One quick step" icon="🛠️">
          <p className="text-sm text-stone-600">{notReady}</p>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card title="Coming up" icon="✈️">
              {upcoming.length === 0 ? (
                <EmptyState>No trips planned yet. Start one with the form, or use 📅 Add to Planner → Trips on an idea.</EmptyState>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {upcoming.map((t) => (
                    <TripCard key={t.id} trip={t} today={today} />
                  ))}
                </ul>
              )}
            </Card>
            {past.length > 0 && (
              <Card title="Past trips" icon="🗺️">
                <ul className="grid gap-3 sm:grid-cols-2">
                  {past.map((t) => (
                    <TripCard key={t.id} trip={t} today={today} />
                  ))}
                </ul>
              </Card>
            )}
          </div>
          <Card title="New trip" icon="➕" className="h-fit">
            <NewTripForm today={today} />
          </Card>
        </div>
      )}
    </>
  );
}

function TripCard({ trip: t, today }: { trip: Trip; today: string }) {
  const timing = tripTiming(t, today);
  const days = tripDays(t);
  return (
    <li className="relative">
      <Link
        href={`/trips/${t.id}?edit=1`}
        className="absolute right-3 bottom-3 z-10 rounded-md px-2 py-1 text-xs text-stone-500 hover:bg-stone-100 hover:text-stone-800"
        aria-label={`Edit ${t.name}`}
      >
        ✏️ Edit
      </Link>
      <Link href={`/trips/${t.id}`} className="block rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-emerald-300 hover:shadow">
        <div className="flex items-start justify-between gap-2">
          <p className="font-semibold text-stone-900">{t.name}</p>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${
              timing.kind === "now" ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : timing.kind === "past" ? "text-stone-400 ring-stone-200" : "bg-sky-50 text-sky-800 ring-sky-200"
            }`}
          >
            {timingLabel(timing)}
          </span>
        </div>
        <p className="mt-0.5 text-sm text-stone-500">📍 {formatLocation(t)}</p>
        <p className="mt-2 text-xs text-stone-500">
          {formatShort(t.startDate)}
          {days > 1 && <> → {formatShort(t.endDate)}</>} · {days} {days === 1 ? "day" : "days"}
        </p>
      </Link>
    </li>
  );
}
