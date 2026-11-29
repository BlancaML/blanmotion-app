// Saved Places & Travel Favorites ("/places").
// The address remembers your filters, e.g. /places?region=Europe&country=Spain&city=Barcelona&cat=restaurant&min=4
// Location filters cascade: Region → Country → City. Each row only lists what fits the row above.

import Link from "next/link";
import { PlaceForm } from "@/components/PlaceForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import type { PlaceCategory, SavedPlace } from "@/lib/data/types";
import { getBookingPlatform } from "@/lib/booking";
import { REGION_STYLES, buildLocationFilters, formatLocation, isRegion, type LocationChip } from "@/lib/geo";
import { getPlacesProvider, searchPlaces, type PlaceSuggestion } from "@/lib/integrations/places";
import { PlacesError } from "@/lib/integrations/places/types";
import { PLACE_CATEGORIES, getPlaceCategory, isPlaceCategory, mapsLinkFor, stars } from "@/lib/places";
import { deletePlaceAction, saveSuggestionAction } from "./actions";

export const metadata = { title: "Places · Daily & Life Hub" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const chip = (active: boolean) =>
  `rounded-full border px-3 py-1 text-xs font-medium ${
    active ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
  }`;

export default async function PlacesPage({ searchParams }: PageProps<"/places">) {
  const params = await searchParams;
  const { user, store } = await getAppContext();

  const requested = {
    region: one(params.region)?.trim() || undefined,
    country: one(params.country)?.trim() || undefined,
    city: one(params.city)?.trim() || undefined,
  };
  const cat: PlaceCategory | undefined = isPlaceCategory(one(params.cat)) ? (one(params.cat) as PlaceCategory) : undefined;
  const min = [3, 4, 5].includes(Number(one(params.min))) ? Number(one(params.min)) : undefined;
  const q = one(params.q)?.trim().slice(0, 100) ?? "";

  const provider = getPlacesProvider();
  const locations = await store.listPlaceLocations(user.id);
  const filters = buildLocationFilters(locations, requested);
  const { region, country, city } = filters.selection;

  const href = (changes: Record<string, string | number | undefined>) => {
    const merged: Record<string, string | number | undefined> = { region, country, city, cat, min, ...changes };
    const qs = new URLSearchParams(
      Object.entries(merged).filter(([, v]) => v !== undefined && v !== "") .map(([k, v]) => [k, String(v)]),
    );
    const s = qs.toString();
    return s ? `/places?${s}` : "/places";
  };

  const places = await store.listPlaces(user.id, { region, country, city, category: cat, minRating: min });
  const where = city ? formatLocation({ city, country: country ?? null }) : (country ?? region);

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

  return (
    <>
      <PageHeader
        title="Saved places"
        subtitle="Restaurants and spots you love around the world, sorted by your own rating. Filter by region, country and city when you travel."
      />

      {/* Filters */}
      <div className="mb-6 space-y-2">
        {/* Picking a region (or country) clears the rows below it, so you see everything in that region. */}
        <FilterRow
          label="Region"
          allHref={href({ region: undefined, country: undefined, city: undefined })}
          active={region}
          chips={filters.regions}
          icon="🌍"
          hrefFor={(value) => href({ region: value, country: undefined, city: undefined })}
        />
        <FilterRow
          label="Country"
          allHref={href({ country: undefined, city: undefined })}
          active={country}
          chips={filters.countries}
          icon="🏳️"
          hrefFor={(value) => href({ country: value, city: undefined })}
        />
        <FilterRow
          label="City"
          allHref={href({ city: undefined })}
          active={city}
          chips={filters.cities}
          icon="📍"
          hrefFor={(value) => href({ city: value })}
        />
        <div className="my-1 border-t border-stone-100" />
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="w-16 text-xs font-medium text-stone-400">Type</span>
          <Link href={href({ cat: undefined })} className={chip(!cat)}>All</Link>
          {PLACE_CATEGORIES.map((c) => (
            <Link key={c.id} href={href({ cat: cat === c.id ? undefined : c.id })} className={chip(cat === c.id)}>
              {c.icon} {c.label}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="w-16 text-xs font-medium text-stone-400">Rating</span>
          <Link href={href({ min: undefined })} className={chip(!min)}>Any</Link>
          {[3, 4, 5].map((m) => (
            <Link key={m} href={href({ min: m })} className={chip(min === m)}>
              {"★".repeat(m)}{m < 5 ? "+" : ""}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <p className="mb-3 text-sm text-stone-500">
            {places.length} {places.length === 1 ? "place" : "places"}
            {where ? <> in <strong className="font-medium text-stone-700">{where}</strong></> : " everywhere"}
            {filters.unsorted > 0 && !where && (
              <span className="text-stone-400"> · {filters.unsorted} without a country yet (edit them to add one)</span>
            )}
          </p>
          {places.length === 0 ? (
            <EmptyState>No saved places match these filters.</EmptyState>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {places.map((p) => (
                <PlaceCard key={p.id} place={p} />
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-6">
          <Card title="Find a place" icon="🔎">
            <form action="/places" method="get" className="space-y-2">
              {region && <input type="hidden" name="region" value={region} />}
              {country && <input type="hidden" name="country" value={country} />}
              {city && <input type="hidden" name="city" value={city} />}
              <div className="flex gap-2">
                <input name="q" defaultValue={q} placeholder="e.g. seafood, museum, tapas" className="field" aria-label="Search places" />
                <button className="shrink-0 rounded-xl bg-stone-900 px-3 text-sm font-medium text-white hover:bg-stone-700">Search</button>
              </div>
              <p className="text-xs text-stone-400">
                Searching: {provider.label}
                {city ? ` in ${city}` : ""}.{" "}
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
                    <form action={saveSuggestionAction} className="mt-1.5 flex items-center gap-2">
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
                      <SubmitButton pendingLabel="Saving…" className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
                        Save
                      </SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Add a place" icon="➕">
            <PlaceForm locations={locations} defaults={{ region, country, city }} />
          </Card>
        </div>
      </div>
    </>
  );
}

function FilterRow({
  label,
  allHref,
  active,
  chips,
  icon,
  hrefFor,
}: {
  label: string;
  allHref: string;
  active: string | undefined;
  chips: LocationChip[];
  icon: string;
  hrefFor: (value: string) => string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-16 text-xs font-medium text-stone-400">{label}</span>
      <Link href={allHref} className={chip(!active)}>All</Link>
      {chips.map((c) => (
        <Link key={c.value} href={hrefFor(c.value)} className={chip(active?.toLowerCase() === c.value.toLowerCase())}>
          {icon} {c.value} <span className="opacity-60">{c.count}</span>
        </Link>
      ))}
    </div>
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
          </div>
        </div>
        <span className="shrink-0 text-sm tracking-tight text-amber-500" aria-label={`${p.rating} out of 5 stars`}>
          {stars(p.rating)}
        </span>
      </div>
      {p.notes && <p className="mt-2 text-sm text-stone-600">{p.notes}</p>}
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
