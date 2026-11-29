// Places ("/places"): ❤️ Favourite Places and ✨ Wishlist, with an interactive map.
// The address remembers your filters, e.g. /places?view=wishlist&region=Europe&country=Spain&city=Barcelona&cat=restaurant&min=4
// Location filters cascade: Region → Country → City. Each dropdown only lists what fits the one above.
// New places come from "Find a place" (Google Places search), or from ✨ Save to Wishlist on the Ideas page.

import Link from "next/link";
import { PlaceFilters, type FilterOption } from "@/components/PlaceFilters";
import { PlacesMap } from "@/components/PlacesMap";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import type { PlaceCategory, PlaceStatus, SavedPlace } from "@/lib/data/types";
import { getBookingPlatform } from "@/lib/booking";
import { REGION_STYLES, buildLocationFilters, formatLocation, isRegion } from "@/lib/geo";
import { buildMapData } from "@/lib/geo-coords";
import { getPlacesProvider, searchPlaces, type PlaceSuggestion } from "@/lib/integrations/places";
import { PlacesError } from "@/lib/integrations/places/types";
import { PLACE_CATEGORIES, PLACE_STATUSES, getPlaceCategory, isPlaceCategory, isPlaceStatus, mapsLinkFor, stars } from "@/lib/places";
import { placesHref, type PlaceFilterValues } from "@/lib/places-url";
import { deletePlaceAction, saveSuggestionAction, setPlaceStatusAction } from "./actions";

export const metadata = { title: "Places · Daily & Life Hub" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function PlacesPage({ searchParams }: PageProps<"/places">) {
  const params = await searchParams;
  const { user, store } = await getAppContext();

  const requested = {
    region: one(params.region)?.trim() || undefined,
    country: one(params.country)?.trim() || undefined,
    city: one(params.city)?.trim() || undefined,
  };
  const view: PlaceStatus | undefined = isPlaceStatus(one(params.view)) ? (one(params.view) as PlaceStatus) : undefined;
  const cat: PlaceCategory | undefined = isPlaceCategory(one(params.cat)) ? (one(params.cat) as PlaceCategory) : undefined;
  const min = [3, 4, 5].includes(Number(one(params.min))) ? Number(one(params.min)) : undefined;
  const q = one(params.q)?.trim().slice(0, 100) ?? "";

  const provider = getPlacesProvider();
  const locations = await store.listPlaceLocations(user.id);
  const filters = buildLocationFilters(locations, requested);
  const { region, country, city } = filters.selection;
  const current: PlaceFilterValues = { view, region, country, city, cat, min: min ? String(min) : undefined };
  const href = (changes: Partial<PlaceFilterValues>) => placesHref({ ...current, ...changes });

  // One query for this location; the tabs, category list and cards are worked out from it.
  const [inLocation, forMap] = await Promise.all([
    store.listPlaces(user.id, { region, country, city }),
    store.listPlaces(user.id, view ? { status: view } : {}),
  ]);
  const counts = { all: inLocation.length, favorite: 0, wishlist: 0 };
  for (const p of inLocation) counts[p.status]++;
  const inView = view ? inLocation.filter((p) => p.status === view) : inLocation;
  // Only the categories you've actually saved here.
  const categoryCounts = new Map<PlaceCategory, number>();
  for (const p of inView) categoryCounts.set(p.category, (categoryCounts.get(p.category) ?? 0) + 1);
  const categoryOptions: FilterOption[] = PLACE_CATEGORIES.filter((c) => categoryCounts.has(c.id) || c.id === cat).map((c) => ({
    value: c.id,
    label: `${c.icon} ${c.label} (${categoryCounts.get(c.id) ?? 0})`,
  }));
  const places = inView.filter((p) => (!cat || p.category === cat) && (!min || (p.status === "favorite" && p.rating >= min)));
  const where = city ? formatLocation({ city, country: country ?? null }) : (country ?? region);

  const map = buildMapData(forMap.map((p) => ({ ...p, icon: getPlaceCategory(p.category).icon })));
  const countryHrefs = Object.fromEntries(
    map.countries.map((c) => [c.country, placesHref({ view, country: c.country })]),
  );
  const option = (chips: { value: string; count: number }[]): FilterOption[] =>
    chips.map((c) => ({ value: c.value, label: `${c.value} (${c.count})` }));

  let suggestions: PlaceSuggestion[] = [];
  let searchError: string | null = null;
  let searchNotice: string | null = null;
  if (q) {
    try {
      const found = await searchPlaces(provider, q, { city });
      suggestions = found.results;
      searchNotice = found.notice;
    } catch (error) {
      searchError = error instanceof PlacesError ? error.message : "Search failed. Please try again.";
    }
  }

  const tabs: { id: PlaceStatus | undefined; label: string; count: number }[] = [
    { id: undefined, label: "All", count: counts.all },
    ...PLACE_STATUSES.map((s) => ({ id: s.id, label: `${s.icon} ${s.label}`, count: counts[s.id] })),
  ];

  return (
    <>
      <PageHeader title="Places" subtitle="Favourite spots you've loved and a wishlist of where to go next. Tap the map to explore a country." />

      {/* View: All / Favourite Places / Wishlist */}
      <nav aria-label="Lists" className="mb-3 flex gap-1 overflow-x-auto rounded-xl bg-stone-200/70 p-1">
        {tabs.map((t) => {
          const active = view === t.id;
          return (
            <Link
              key={t.label}
              href={href({ view: t.id, cat: undefined, min: undefined })}
              aria-current={active ? "page" : undefined}
              scroll={false}
              className={`flex-1 rounded-lg px-2 py-1.5 text-center text-xs font-semibold whitespace-nowrap sm:text-sm ${
                active ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"
              }`}
            >
              {t.label} <span className="font-normal opacity-60">{t.count}</span>
            </Link>
          );
        })}
      </nav>

      <PlaceFilters
        values={current}
        regions={option(filters.regions)}
        countries={option(filters.countries)}
        cities={option(filters.cities)}
        categories={categoryOptions}
      />

      <div className="mb-6">
        <PlacesMap
          cities={map.cities}
          countries={map.countries}
          selectedCountry={country ?? null}
          countryHrefs={countryHrefs}
          worldHref={placesHref({ view })}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <p className="mb-3 text-sm text-stone-500">
            {places.length} {places.length === 1 ? "place" : "places"}
            {view ? <> in your {view === "wishlist" ? "wishlist" : "favourites"}</> : null}
            {where ? <> in <strong className="font-medium text-stone-700">{where}</strong></> : " everywhere"}
            {filters.unsorted > 0 && !where && (
              <span className="text-stone-400"> · {filters.unsorted} without a country yet (edit them to add one)</span>
            )}
          </p>
          {places.length === 0 ? (
            <EmptyState>
              {inLocation.length === 0 || !view ? "No saved places match these filters." : PLACE_STATUSES.find((s) => s.id === view)!.empty}
            </EmptyState>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {places.map((p) => (
                <PlaceCard key={p.id} place={p} />
              ))}
            </ul>
          )}
        </div>

        <div className="order-first space-y-6 xl:order-none">
          <Card title="Find a place" icon="🔎">
            <form action="/places" method="get" className="space-y-2">
              {view && <input type="hidden" name="view" value={view} />}
              {region && <input type="hidden" name="region" value={region} />}
              {country && <input type="hidden" name="country" value={country} />}
              {city && <input type="hidden" name="city" value={city} />}
              <div className="flex gap-2">
                <input name="q" defaultValue={q} placeholder="e.g. seafood, museum, tapas" className="field" aria-label="Search places" />
                <button className="shrink-0 rounded-xl bg-stone-900 px-3 text-sm font-medium text-white hover:bg-stone-700">Search</button>
              </div>
              <p className="text-xs text-stone-400">
                Searching: {provider.label}
                {city ? ` in ${city}` : ""}. Save results to ❤️ Favourites (with your rating) or ✨ Wishlist.{" "}
                {provider.id === "demo" && "Set PLACES_PROVIDER=google and GOOGLE_PLACES_API_KEY to search all of Google Maps."}
              </p>
            </form>
            {searchError && <p className="mt-3 text-sm text-red-600">{searchError}</p>}
            {searchNotice && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{searchNotice}</p>}
            {q && !searchError && suggestions.length === 0 && <p className="mt-3 text-sm text-stone-500">No results for “{q}”.</p>}
            {suggestions.length > 0 && (
              <ul className="mt-3 divide-y divide-stone-100">
                {suggestions.map((s) => (
                  <li key={`${s.name}-${s.city}`} className="py-2.5">
                    <p className="text-sm font-medium text-stone-800">
                      {getPlaceCategory(s.category).icon} {s.name}
                    </p>
                    <p className="text-xs text-stone-500">
                      {formatLocation(s)}
                      {s.address && s.address !== s.city ? ` · ${s.address}` : ""}
                      {s.publicRating ? ` · ${s.publicRating}★ public rating` : ""}
                    </p>
                    <form action={saveSuggestionAction} className="mt-1.5 flex flex-wrap items-center gap-2">
                      <input type="hidden" name="name" value={s.name} />
                      <input type="hidden" name="region" value={s.region ?? ""} />
                      <input type="hidden" name="country" value={s.country ?? ""} />
                      <input type="hidden" name="city" value={s.city} />
                      <input type="hidden" name="bookingPlatform" value={s.bookingPlatform ?? ""} />
                      <input type="hidden" name="bookingUrl" value={s.bookingUrl ?? ""} />
                      <input type="hidden" name="phone" value={s.phone ?? ""} />
                      <input type="hidden" name="email" value={s.email ?? ""} />
                      <input type="hidden" name="priceRange" value={s.priceRange ?? ""} />
                      <input type="hidden" name="category" value={s.category} />
                      <input type="hidden" name="address" value={s.address ?? ""} />
                      <input type="hidden" name="mapsUrl" value={s.mapsUrl ?? ""} />
                      <input type="hidden" name="googlePlaceId" value={s.googlePlaceId ?? ""} />
                      <select name="rating" defaultValue="4" aria-label="Your rating" className="field !w-auto !py-1 text-xs">
                        {[5, 4, 3, 2, 1].map((r) => (
                          <option key={r} value={r}>{stars(r)}</option>
                        ))}
                      </select>
                      <SubmitButton name="status" value="favorite" pendingLabel="Saving…" className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
                        ❤️ Save
                      </SubmitButton>
                      <SubmitButton name="status" value="wishlist" pendingLabel="Saving…" className="rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 ring-1 ring-violet-200 hover:bg-violet-100">
                        ✨ Wishlist
                      </SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function PlaceCard({ place: p }: { place: SavedPlace }) {
  const category = getPlaceCategory(p.category);
  const ask = `Find a table for 2 at ${p.name} in ${p.city} this Friday at 21:00`;
  const region = isRegion(p.region) ? p.region : null;
  return (
    <li className="flex flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium text-stone-900">
            <span aria-hidden>{category.icon}</span> {p.name}
          </p>
          <p className="text-xs text-stone-500">
            {formatLocation(p)} · {category.label}
            {p.priceRange && <span className="font-semibold text-stone-700"> · {p.priceRange}</span>}
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {region && (
              <span className={`rounded-full px-1.5 py-px text-[10px] font-medium ring-1 ${REGION_STYLES[region]}`}>{region}</span>
            )}
            {p.category === "restaurant" &&
              (p.bookingPlatform ? (
                <span className={`rounded-full px-1.5 py-px text-[10px] font-medium ring-1 ${getBookingPlatform(p.bookingPlatform).badge}`}>
                  {getBookingPlatform(p.bookingPlatform).label}
                </span>
              ) : (
                <span className="rounded-full px-1.5 py-px text-[10px] font-medium text-stone-400 ring-1 ring-stone-200">
                  Booking: not set
                </span>
              ))}
            {p.bookingStatus === "booked" && (
              <span className="rounded-full bg-emerald-50 px-1.5 py-px text-[10px] font-semibold text-emerald-800 ring-1 ring-emerald-300">✅ Booked</span>
            )}
            {p.bookingStatus === "pending" && (
              <span className="rounded-full bg-amber-50 px-1.5 py-px text-[10px] font-semibold text-amber-800 ring-1 ring-amber-300">⏳ Pending booking</span>
            )}
          </div>
        </div>
        {p.status === "wishlist" ? (
          <span className="shrink-0 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-200">✨ Wishlist</span>
        ) : (
          <span className="shrink-0 text-sm tracking-tight text-amber-500" aria-label={`${p.rating} out of 5 stars`}>
            {stars(p.rating)}
          </span>
        )}
      </div>
      {p.notes && <p className="mt-2 text-sm text-stone-600">{p.notes}</p>}
      <StatusToggle place={p} />
      <div className="mt-auto flex flex-wrap items-center gap-1 pt-3 text-xs">
        <a
          href={mapsLinkFor(p)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md px-2 py-1 font-medium text-emerald-700 hover:bg-emerald-50"
        >
          Open in Maps ↗
        </a>
        {p.category === "restaurant" && (
          <Link
            href={`/planner?ask=${encodeURIComponent(ask)}#concierge`}
            className="rounded-md px-2 py-1 font-medium text-violet-700 hover:bg-violet-50"
          >
            🤖 Reserve…
          </Link>
        )}
        <Link href={`/places/${p.id}/edit`} className="ml-auto rounded-md px-2 py-1 text-stone-500 hover:bg-stone-100 hover:text-stone-800">
          Edit
        </Link>
        <form action={deletePlaceAction}>
          <input type="hidden" name="id" value={p.id} />
          <SubmitButton
            confirm={`Delete “${p.name}” from your saved places?`}
            className="rounded-md px-2 py-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
          >
            Delete
          </SubmitButton>
        </form>
      </div>
    </li>
  );
}

/** One click to move a place between the two lists. Moving to favourites asks for your rating. */
function StatusToggle({ place: p }: { place: SavedPlace }) {
  if (p.status === "favorite") {
    return (
      <form action={setPlaceStatusAction} className="mt-2">
        <input type="hidden" name="id" value={p.id} />
        <SubmitButton name="status" value="wishlist" pendingLabel="Moving…" className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-violet-700 ring-1 ring-violet-200 hover:bg-violet-50">
          ✨ Move to Wishlist
        </SubmitButton>
      </form>
    );
  }
  return (
    <form action={setPlaceStatusAction} className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-stone-50 p-1.5">
      <input type="hidden" name="id" value={p.id} />
      <span className="text-[11px] text-stone-500">Been there?</span>
      <select name="rating" defaultValue="4" aria-label={`Your rating for ${p.name}`} className="field !w-auto !py-0.5 text-[11px]">
        {[5, 4, 3, 2, 1].map((r) => (
          <option key={r} value={r}>{stars(r)}</option>
        ))}
      </select>
      <SubmitButton name="status" value="favorite" pendingLabel="Moving…" className="rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700">
        ❤️ Move to Favourites
      </SubmitButton>
    </form>
  );
}
