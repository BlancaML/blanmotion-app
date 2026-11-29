"use client";

// The saved-place form, used both to add a place and to edit one.
// Location is Region → Country → City. Typing a city or country you've used before (or a
// well-known one) fills in the rest for you; you can still change it.

import { useActionState, useState } from "react";
import { createPlaceAction, updatePlaceAction } from "@/app/(app)/places/actions";
import type { FormState } from "@/app/(app)/action-helpers";
import { BOOKING_PLATFORMS, PRICE_RANGES } from "@/lib/booking";
import type { PlaceLocation, SavedPlace } from "@/lib/data/types";
import { KNOWN_COUNTRIES, REGIONS, canonicalCountry, guessLocation, regionForCountry } from "@/lib/geo";
import { PLACE_CATEGORIES, stars } from "@/lib/places";
import { SubmitButton } from "./SubmitButton";

type Defaults = { region?: string; country?: string; city?: string };

export function PlaceForm({
  place,
  locations,
  defaults = {},
}: {
  place?: SavedPlace;
  locations: PlaceLocation[];
  defaults?: Defaults;
}) {
  const editing = Boolean(place);
  const [state, formAction] = useActionState<FormState, FormData>(editing ? updatePlaceAction : createPlaceAction, null);
  // A fresh key after each successful save empties the "add" form.
  return (
    <PlaceFormFields
      key={state?.ok ? state.message : "form"}
      place={place}
      locations={locations}
      defaults={defaults}
      state={state}
      formAction={formAction}
    />
  );
}

function PlaceFormFields({
  place,
  locations,
  defaults,
  state,
  formAction,
}: {
  place?: SavedPlace;
  locations: PlaceLocation[];
  defaults: Defaults;
  state: FormState;
  formAction: (form: FormData) => void;
}) {
  const editing = Boolean(place);
  const [region, setRegion] = useState(place?.region ?? defaults.region ?? "");
  const [country, setCountry] = useState(place?.country ?? defaults.country ?? "");
  const [city, setCity] = useState(place?.city ?? defaults.city ?? "");
  const [hint, setHint] = useState<string | null>(null);

  const cities = [...new Set(locations.map((l) => l.city))];
  const countries = [...new Set([...locations.flatMap((l) => (l.country ? [l.country] : [])), ...KNOWN_COUNTRIES])];

  const onCountry = (value: string) => {
    setCountry(value);
    const known = regionForCountry(value);
    if (known) {
      setRegion(known);
      setHint(`Region set to ${known} for ${canonicalCountry(value)}.`);
    }
  };

  const onCity = (value: string) => {
    setCity(value);
    if (country.trim()) return; // don't overwrite a country you typed
    const saved = locations.find((l) => l.city.toLowerCase() === value.trim().toLowerCase() && l.country);
    const guess = saved?.country ? { country: saved.country, region: saved.region ?? regionForCountry(saved.country) } : guessLocation(value);
    if (guess?.country) {
      setCountry(guess.country);
      if (guess.region) setRegion(guess.region);
      setHint(`Filled in ${guess.country}${guess.region ? ` · ${guess.region}` : ""}. Change it if that's wrong.`);
    }
  };

  const hasBooking = Boolean(place?.bookingPlatform || place?.bookingUrl || place?.phone || place?.email);

  return (
    <form action={formAction} className="space-y-3">
      {place && <input type="hidden" name="id" value={place.id} />}
      {place?.googlePlaceId && <input type="hidden" name="googlePlaceId" value={place.googlePlaceId} />}
      <div>
        <label className="label" htmlFor="place-name">Name</label>
        <input id="place-name" name="name" required maxLength={80} placeholder="e.g. Brasa del Born" defaultValue={place?.name} className="field" />
      </div>

      <fieldset className="space-y-3 rounded-xl border border-stone-100 bg-stone-50/60 p-3">
        <legend className="px-1 text-xs font-medium text-stone-500">Where is it?</legend>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="place-city">City / area</label>
            <input
              id="place-city"
              name="city"
              required
              maxLength={60}
              list="known-cities"
              placeholder="e.g. Barcelona"
              value={city}
              onChange={(e) => onCity(e.target.value)}
              className="field"
            />
            <datalist id="known-cities">
              {cities.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="label" htmlFor="place-country">Country</label>
            <input
              id="place-country"
              name="country"
              required
              maxLength={60}
              list="known-countries"
              placeholder="e.g. Spain"
              value={country}
              onChange={(e) => onCountry(e.target.value)}
              className="field"
            />
            <datalist id="known-countries">
              {countries.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="place-region">Region / continent</label>
          <select id="place-region" name="region" value={region} onChange={(e) => setRegion(e.target.value)} className="field">
            <option value="">Choose…</option>
            {REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-stone-400" aria-live="polite">
            {hint ?? "Filled in automatically for well-known countries and cities."}
          </p>
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="place-category">Category</label>
          <select id="place-category" name="category" className="field" defaultValue={place?.category ?? "restaurant"}>
            {PLACE_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="place-rating">Your rating</label>
          <select id="place-rating" name="rating" className="field" defaultValue={String(place?.rating ?? 4)}>
            {[5, 4, 3, 2, 1].map((r) => (
              <option key={r} value={r}>
                {stars(r)} ({r})
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="place-price">Price range (optional)</label>
        <select id="place-price" name="priceRange" defaultValue={place?.priceRange ?? ""} className="field">
          <option value="">Not sure</option>
          {PRICE_RANGES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="place-notes">Notes (optional)</label>
        <textarea id="place-notes" name="notes" rows={2} maxLength={500} placeholder="What to order, who to go with…" defaultValue={place?.notes ?? ""} className="field" />
      </div>
      <div>
        <label className="label" htmlFor="place-maps">Google Maps link (optional)</label>
        <input id="place-maps" name="mapsUrl" type="url" maxLength={500} placeholder="https://maps.app.goo.gl/…" defaultValue={place?.mapsUrl ?? ""} className="field" />
        <p className="mt-1 text-xs text-stone-400">Leave empty and we&apos;ll link to a Google Maps search instead.</p>
      </div>

      <details open={hasBooking} className="rounded-xl border border-stone-100 p-3 [&_summary]:cursor-pointer">
        <summary className="text-xs font-medium text-stone-600">Booking details (used by the restaurant concierge)</summary>
        <div className="mt-3 space-y-3">
          <div>
            <label className="label" htmlFor="place-platform">How does it take bookings?</label>
            <select id="place-platform" name="bookingPlatform" defaultValue={place?.bookingPlatform ?? ""} className="field">
              <option value="">Not sure</option>
              {BOOKING_PLATFORMS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="place-booking-url">Booking page link (optional)</label>
            <input id="place-booking-url" name="bookingUrl" type="url" maxLength={500} placeholder="https://…" defaultValue={place?.bookingUrl ?? ""} className="field" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="place-phone">Phone (optional)</label>
              <input id="place-phone" name="phone" type="tel" maxLength={30} placeholder="+34 …" defaultValue={place?.phone ?? ""} className="field" />
            </div>
            <div>
              <label className="label" htmlFor="place-email">Email (optional)</label>
              <input id="place-email" name="email" type="email" maxLength={120} placeholder="bookings@…" defaultValue={place?.email ?? ""} className="field" />
            </div>
          </div>
        </div>
      </details>

      {state && (
        <p role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
          {state.message}
        </p>
      )}

      <SubmitButton
        pendingLabel="Saving…"
        className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
      >
        {editing ? "Save changes" : "Save place"}
      </SubmitButton>
    </form>
  );
}
