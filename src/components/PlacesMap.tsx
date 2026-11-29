"use client";

// The interactive map at the top of /places (Leaflet + free OpenStreetMap tiles, no API key).
//
// Leaflet only works in a browser (it needs `window`), so it's loaded inside useEffect: the server
// renders an empty box and the map appears once the page is in the browser. Server rendering never breaks.
//
//  • World view: one bubble per country (bigger = more places) and a dot per city.
//  • Click a country bubble or a city marker → that country is selected: the page filters to it and the map zooms in.

import "leaflet/dist/leaflet.css";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import type { MapCity, MapCountry } from "@/lib/geo-coords";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function PlacesMap({
  cities,
  countries,
  selectedCountry,
  countryHrefs,
  worldHref,
}: {
  cities: MapCity[];
  countries: MapCountry[];
  selectedCountry: string | null;
  /** Where clicking each country goes (keeps your other filters). */
  countryHrefs: Record<string, string>;
  worldHref: string;
}) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    import("leaflet")
      .then((L) => {
        if (cancelled || !box.current || map.current) return;
        leaflet.current = L;
        const m = L.map(box.current, { worldCopyJump: true, scrollWheelZoom: false, zoomControl: true, attributionControl: true });
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(m);
        m.setView([30, 10], 2);
        map.current = m;
        layer.current = L.layerGroup().addTo(m);
        setReady(true);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      layer.current = null;
    };
  }, []);

  // Draw the markers (again) whenever the places or the selected country change.
  useEffect(() => {
    const L = leaflet.current;
    const m = map.current;
    const group = layer.current;
    if (!ready || !L || !m || !group) return;
    group.clearLayers();
    const same = (a: string | null, b: string | null) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase();
    const shown = selectedCountry ? cities.filter((c) => same(c.country, selectedCountry)) : cities;
    const goTo = (country: string | null) => {
      const href = country ? countryHrefs[country] : undefined;
      if (href) router.push(href, { scroll: false });
    };

    if (!selectedCountry) {
      const max = Math.max(1, ...countries.map((c) => c.count));
      for (const c of countries) {
        L.circleMarker(c.at, {
          radius: 10 + 14 * Math.sqrt(c.count / max),
          color: "#047857",
          weight: 1.5,
          fillColor: "#10b981",
          fillOpacity: 0.25,
        })
          .bindTooltip(`${escapeHtml(c.country)} · ${c.count} ${c.count === 1 ? "place" : "places"}`, { direction: "top" })
          .on("click", () => goTo(c.country))
          .addTo(group);
      }
    }

    for (const c of shown) {
      const favourites = c.places.filter((p) => p.status === "favorite").length;
      const wishlist = c.places.length - favourites;
      const list = c.places
        .slice(0, 8)
        .map((p) => `<li>${p.icon} ${escapeHtml(p.name)}${p.status === "wishlist" ? " ✨" : ""}</li>`)
        .join("");
      const more = c.places.length > 8 ? `<li style="color:#a8a29e">+${c.places.length - 8} more</li>` : "";
      L.circleMarker(c.at, {
        radius: selectedCountry ? 8 : 4,
        color: wishlist && !favourites ? "#7c3aed" : "#b45309",
        weight: 2,
        fillColor: wishlist && !favourites ? "#a78bfa" : "#f59e0b",
        fillOpacity: 0.9,
      })
        .bindTooltip(`${escapeHtml(c.label)} · ${c.places.length}`, { direction: "top" })
        .bindPopup(
          `<strong>${escapeHtml(c.label)}</strong><ul style="margin:4px 0 0;padding:0;list-style:none;font-size:12px;line-height:1.5">${list}${more}</ul>`,
        )
        .on("click", () => {
          if (!selectedCountry) goTo(c.country);
        })
        .addTo(group);
    }

    if (selectedCountry && shown.length > 0) {
      const bounds = L.latLngBounds(shown.map((c) => c.at));
      m.flyToBounds(bounds.pad(0.4), { maxZoom: shown.length === 1 ? 9 : 7, duration: 0.6 });
    } else if (selectedCountry) {
      const c = countries.find((c) => same(c.country, selectedCountry));
      if (c) m.flyTo(c.at, 5, { duration: 0.6 });
    } else if (cities.length > 0) {
      // World view: fit every place you've saved.
      m.flyToBounds(L.latLngBounds(cities.map((c) => c.at)).pad(0.3), { maxZoom: 4, duration: 0.4 });
    } else {
      m.flyTo([30, 10], 2, { duration: 0.4 });
    }
  }, [ready, cities, countries, selectedCountry, countryHrefs, router]);

  return (
    // `isolate` keeps Leaflet's own layers (z-index 400–1000) under the app's sticky menus.
    <div className="relative isolate z-0 overflow-hidden rounded-2xl border border-stone-200 bg-stone-100 shadow-sm">
      <div ref={box} className="h-56 w-full sm:h-72" role="application" aria-label="Map of your saved places" />
      {!ready && !failed && <p className="absolute inset-0 grid place-items-center text-xs text-stone-400">Loading map…</p>}
      {failed && <p className="absolute inset-0 grid place-items-center text-xs text-stone-500">The map couldn&apos;t load. Your places are listed below.</p>}
      <div className="pointer-events-none absolute inset-x-2 bottom-2 z-[1000] flex flex-wrap items-center justify-between gap-2">
        <span className="pointer-events-auto rounded-full bg-white/90 px-2.5 py-1 text-[11px] text-stone-600 shadow-sm ring-1 ring-stone-200">
          <span className="text-amber-600">●</span> Favourites <span className="ml-1.5 text-violet-600">●</span> Wishlist
          {!selectedCountry && <span className="hidden sm:inline"> · tap a country to zoom in</span>}
        </span>
        {selectedCountry && (
          <button
            type="button"
            onClick={() => router.push(worldHref, { scroll: false })}
            className="pointer-events-auto rounded-full bg-white px-3 py-1 text-xs font-medium text-stone-700 shadow-sm ring-1 ring-stone-200 hover:bg-stone-50"
          >
            🌍 World view
          </button>
        )}
      </div>
    </div>
  );
}
