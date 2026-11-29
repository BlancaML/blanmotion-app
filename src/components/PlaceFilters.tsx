"use client";

// Compact dropdown filters for /places (Region → Country → City, Category, Rating).
// On phones they fold into one "Filters" button, so the map and your places show straight away.
// Picking a region clears the country and city below it (and a country clears the city), like before.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { placesHref, type PlaceFilterValues } from "@/lib/places-url";

export type FilterOption = { value: string; label: string };

const ORDER: (keyof PlaceFilterValues)[] = ["region", "country", "city"];

export function PlaceFilters({
  values,
  regions,
  countries,
  cities,
  categories,
}: {
  values: PlaceFilterValues;
  regions: FilterOption[];
  countries: FilterOption[];
  cities: FilterOption[];
  categories: FilterOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const active = (["region", "country", "city", "cat", "min"] as const).filter((k) => values[k]).length;

  const change = (name: keyof PlaceFilterValues, value: string) => {
    const next: PlaceFilterValues = { ...values, [name]: value || undefined };
    // A new region / country clears the more specific rows below it.
    const level = ORDER.indexOf(name);
    if (level >= 0) for (const below of ORDER.slice(level + 1)) next[below] = undefined;
    router.push(placesHref(next), { scroll: false });
  };

  const select = (name: keyof PlaceFilterValues, label: string, all: string, options: FilterOption[]) => (
    <label className="block min-w-0">
      <span className="mb-0.5 block text-[11px] font-medium text-stone-400">{label}</span>
      <select
        name={name}
        value={values[name] ?? ""}
        onChange={(e) => change(name, e.target.value)}
        className="field !py-1.5 text-sm"
        disabled={options.length === 0 && !values[name]}
      >
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="mb-4">
      <div className="mb-2 flex items-center gap-2 sm:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="place-filters"
          onClick={() => setOpen((o) => !o)}
          className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-sm"
        >
          ⚙️ Filters{active ? ` · ${active} on` : ""} {open ? "▴" : "▾"}
        </button>
        {active > 0 && (
          <button type="button" onClick={() => router.push(placesHref({ view: values.view }), { scroll: false })} className="text-xs text-stone-500 underline">
            Clear
          </button>
        )}
      </div>
      <div id="place-filters" className={`${open ? "grid" : "hidden"} grid-cols-2 gap-2 sm:grid sm:grid-cols-3 lg:grid-cols-5`}>
        {select("region", "🌍 Region", "All regions", regions)}
        {select("country", "🏳️ Country", "All countries", countries)}
        {select("city", "📍 City", "All cities", cities)}
        {select("cat", "🏷️ Category", "All categories", categories)}
        {select("min", "⭐ Rating", "Any rating", [
          { value: "3", label: "★★★ and up" },
          { value: "4", label: "★★★★ and up" },
          { value: "5", label: "★★★★★ only" },
        ])}
      </div>
    </div>
  );
}
