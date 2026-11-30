// One trip ("/trips/12"): dates and countdown, the Planner events during the trip (with restaurant
// booking status), your Favourites and Wishlist places in that city, and the packing list.

import Link from "next/link";
import { notFound } from "next/navigation";
import { PlannerItemRow } from "@/components/PlannerItemRow";
import { SubmitButton } from "@/components/SubmitButton";
import { EditTripPanel, PackingList, PackingSuggest, TripPlannerSwitch } from "@/components/TripForms";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { formatLong, formatShort } from "@/lib/dates";
import { FeatureNotReadyError } from "@/lib/data/types";
import { formatLocation } from "@/lib/geo";
import { getPlaceCategory, mapsLinkFor, stars } from "@/lib/places";
import { guessTripKinds, weatherFor, weatherLabel } from "@/lib/packing";
import { plannerLinkFor, timingLabel, tripDays, tripDaysInPlanner, tripTiming } from "@/lib/trips";
import { deleteTripAction } from "../actions";

export async function generateMetadata({ params }: PageProps<"/trips/[id]">) {
  const { id } = await params;
  const { user, store } = await getAppContext();
  const trip = Number.isInteger(Number(id)) ? await store.getTrip(user.id, Number(id)).catch(() => null) : null;
  return { title: `${trip?.name ?? "Trip"} · Daily & Life Hub` };
}

export default async function TripPage({ params, searchParams }: PageProps<"/trips/[id]">) {
  const { id } = await params;
  const { edit } = await searchParams;
  const tripId = Number(id);
  if (!Number.isInteger(tripId) || tripId <= 0) notFound();
  const { user, store, today } = await getAppContext();

  let trip;
  try {
    trip = await store.getTrip(user.id, tripId);
  } catch (error) {
    if (error instanceof FeatureNotReadyError) notFound();
    throw error;
  }
  if (!trip) notFound();

  const [allPlans, places, packing, settings] = await Promise.all([
    store.listPlannerItems(user.id, { from: trip.startDate, to: trip.endDate }),
    store.listPlaces(user.id, { city: trip.city }),
    store.listTripItems(user.id, trip.id),
    store.getSettings(user.id),
  ]);
  // The trip's own "Trip: …" day events are shown by the Planner box, not repeated in the list of plans.
  const tripDayEvents = tripDaysInPlanner(trip, allPlans);
  const plans = allPlans.filter((p) => !tripDayEvents.includes(p));
  const timing = tripTiming(trip, today);
  const days = tripDays(trip);
  const wishlist = places.filter((p) => p.status === "wishlist");
  const favourites = places.filter((p) => p.status === "favorite");

  return (
    <>
      <PageHeader
        title={trip.name}
        subtitle={`📍 ${formatLocation(trip)} · ${formatShort(trip.startDate)}${days > 1 ? ` → ${formatShort(trip.endDate)}` : ""} · ${days} ${days === 1 ? "day" : "days"}`}
      >
        <span className="rounded-full bg-sky-50 px-3 py-1 text-sm font-semibold text-sky-800 ring-1 ring-sky-200">{timingLabel(timing)}</span>
      </PageHeader>

      <div className="-mt-3 mb-6 flex flex-wrap items-start gap-2">
        <EditTripPanel trip={trip} startOpen={edit === "1"} />
      </div>
      {trip.notes && <p className="-mt-3 mb-6 text-sm text-stone-600">📝 {trip.notes}</p>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card
            title="Plans"
            icon="📅"
            action={
              <Link href={plannerLinkFor(trip)} className="text-xs font-medium text-emerald-700 hover:underline">
                + Add in Planner
              </Link>
            }
          >
            {plans.length === 0 ? (
              <EmptyState>Nothing in your Planner between {formatShort(trip.startDate)} and {formatShort(trip.endDate)} yet.</EmptyState>
            ) : (
              <ul className="divide-y divide-stone-100">
                {plans.map((item, i) => (
                  <div key={item.id}>
                    {(i === 0 || plans[i - 1].date !== item.date) && (
                      <p className="pt-3 text-xs font-semibold text-stone-500">{formatLong(item.date)}</p>
                    )}
                    <PlannerItemRow item={item} />
                  </div>
                ))}
              </ul>
            )}
          </Card>

          <Card
            title={`Places in ${trip.city}`}
            icon="📍"
            action={
              <Link href={`/places?city=${encodeURIComponent(trip.city)}`} className="text-xs font-medium text-emerald-700 hover:underline">
                Find more →
              </Link>
            }
          >
            {places.length === 0 ? (
              <EmptyState>No saved places in {trip.city} yet. Use Find a place on the Places page, or ✨ Save to Wishlist on an idea.</EmptyState>
            ) : (
              <div className="space-y-4">
                {[
                  { title: "✨ Wishlist", list: wishlist },
                  { title: "❤️ Favourites", list: favourites },
                ]
                  .filter((g) => g.list.length > 0)
                  .map((g) => (
                    <div key={g.title}>
                      <p className="mb-1.5 text-xs font-semibold text-stone-500">{g.title}</p>
                      <ul className="grid gap-2 sm:grid-cols-2">
                        {g.list.map((p) => (
                          <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 px-3 py-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-stone-800">
                                {getPlaceCategory(p.category).icon} {p.name}
                              </p>
                              <p className="text-xs text-stone-500">
                                {p.status === "favorite" ? <span className="text-amber-500">{stars(p.rating)}</span> : getPlaceCategory(p.category).label}
                              </p>
                            </div>
                            <a href={mapsLinkFor(p)} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-medium text-emerald-700 hover:underline">
                              Maps ↗
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>
            )}
          </Card>
        </div>

        {/* On phones this column (Planner status + packing list) comes first. */}
        <div className="order-first space-y-6 lg:order-none">
          <TripPlannerSwitch tripId={trip.id} inPlanner={tripDayEvents.length} days={days} />
          <Card title="Packing list" icon="🎒">
            <div className="space-y-4">
              <PackingSuggest
                tripId={trip.id}
                kinds={guessTripKinds(trip)}
                weather={`${weatherLabel(weatherFor(trip.country, Number(trip.startDate.slice(5, 7))))} in ${trip.city} then`}
                provider={settings.llmProvider}
              />
              <PackingList tripId={trip.id} items={packing} />
            </div>
          </Card>
          <form action={deleteTripAction} className="text-right">
            <input type="hidden" name="id" value={trip.id} />
            <SubmitButton
              confirm={`Delete the trip “${trip.name}”? Its packing list and its ✈️ day events in the Planner go too. Your other plans and saved places stay.`}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-red-600 ring-1 ring-red-200 hover:bg-red-50"
            >
              🗑 Delete trip
            </SubmitButton>
          </form>
        </div>
      </div>
    </>
  );
}
