// World regions, countries and cities for Saved Places (Region → Country → City).
// Plain data and functions (no database code), so the server, the forms and the tests can share them.

import type { PlaceLocation } from "./data/types";

export type { PlaceLocation };

export const REGIONS = ["Europe", "North America", "Latin America", "Asia", "Middle East & Africa", "Oceania"] as const;
export type Region = (typeof REGIONS)[number];

export function isRegion(value: unknown): value is Region {
  return REGIONS.includes(value as Region);
}

/** Colours for the small region badge on place cards. */
export const REGION_STYLES: Record<Region, string> = {
  Europe: "bg-sky-50 text-sky-700 ring-sky-200",
  "North America": "bg-rose-50 text-rose-700 ring-rose-200",
  "Latin America": "bg-lime-50 text-lime-700 ring-lime-200",
  Asia: "bg-amber-50 text-amber-700 ring-amber-200",
  "Middle East & Africa": "bg-orange-50 text-orange-700 ring-orange-200",
  Oceania: "bg-teal-50 text-teal-700 ring-teal-200",
};

const COUNTRIES_BY_REGION: Record<Region, string[]> = {
  Europe: [
    "Spain", "Portugal", "France", "Italy", "United Kingdom", "Ireland", "Germany", "Netherlands", "Belgium",
    "Switzerland", "Austria", "Greece", "Denmark", "Sweden", "Norway", "Finland", "Iceland", "Poland", "Czechia",
    "Hungary", "Croatia", "Estonia", "Georgia",
  ],
  "North America": ["United States", "Canada"],
  "Latin America": ["Mexico", "Brazil", "Argentina", "Chile", "Peru", "Colombia", "Cuba", "Costa Rica", "Uruguay"],
  Asia: [
    "Japan", "China", "South Korea", "Thailand", "Vietnam", "Singapore", "Indonesia", "India", "Malaysia",
    "Philippines", "Hong Kong", "Taiwan",
  ],
  "Middle East & Africa": [
    "Morocco", "Egypt", "South Africa", "Kenya", "Tanzania", "United Arab Emirates", "Israel", "Jordan", "Qatar", "Tunisia",
  ],
  Oceania: ["Australia", "New Zealand", "Fiji"],
};

const COUNTRY_ALIASES: Record<string, string> = {
  usa: "United States", us: "United States", "u.s.": "United States", "u.s.a.": "United States",
  "united states of america": "United States", america: "United States",
  uk: "United Kingdom", "u.k.": "United Kingdom", england: "United Kingdom", scotland: "United Kingdom",
  wales: "United Kingdom", "great britain": "United Kingdom", britain: "United Kingdom",
  holland: "Netherlands", "the netherlands": "Netherlands", "czech republic": "Czechia",
  uae: "United Arab Emirates", korea: "South Korea", espana: "Spain", "españa": "Spain", deutschland: "Germany",
  italia: "Italy", brasil: "Brazil", "méxico": "Mexico", nippon: "Japan",
};

// Well-known cities, so old places can be filled in automatically and the form can suggest a country.
const CITY_COUNTRY: Record<string, string> = {
  barcelona: "Spain", madrid: "Spain", valencia: "Spain", seville: "Spain", sevilla: "Spain", malaga: "Spain",
  bilbao: "Spain", "san sebastian": "Spain", "palma": "Spain", granada: "Spain",
  marbella: "Spain", leon: "Spain", "vitoria-gasteiz": "Spain", vitoria: "Spain",
  tallinn: "Estonia", krakow: "Poland", warsaw: "Poland", mestia: "Georgia", tbilisi: "Georgia",
  lisbon: "Portugal", lisboa: "Portugal", porto: "Portugal",
  paris: "France", lyon: "France", marseille: "France",
  london: "United Kingdom", edinburgh: "United Kingdom", manchester: "United Kingdom", dublin: "Ireland",
  rome: "Italy", milan: "Italy", florence: "Italy", venice: "Italy", naples: "Italy",
  berlin: "Germany", munich: "Germany", amsterdam: "Netherlands", brussels: "Belgium", vienna: "Austria",
  zurich: "Switzerland", geneva: "Switzerland", prague: "Czechia", budapest: "Hungary", copenhagen: "Denmark",
  stockholm: "Sweden", oslo: "Norway", helsinki: "Finland", reykjavik: "Iceland", athens: "Greece", dubrovnik: "Croatia",
  "new york": "United States", "new york city": "United States", nyc: "United States", "san francisco": "United States",
  "los angeles": "United States", chicago: "United States", miami: "United States", boston: "United States",
  toronto: "Canada", vancouver: "Canada", montreal: "Canada", banff: "Canada", whistler: "Canada",
  "mexico city": "Mexico", "buenos aires": "Argentina", "rio de janeiro": "Brazil", "sao paulo": "Brazil", lima: "Peru",
  tokyo: "Japan", kyoto: "Japan", osaka: "Japan", seoul: "South Korea", bangkok: "Thailand", singapore: "Singapore",
  "hong kong": "Hong Kong", hanoi: "Vietnam", bali: "Indonesia", delhi: "India", "new delhi": "India", jaipur: "India",
  marrakech: "Morocco", cairo: "Egypt", "cape town": "South Africa", dubai: "United Arab Emirates",
  sydney: "Australia", melbourne: "Australia", auckland: "New Zealand",
};

const normaliseKey = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/\s+/g, " ");

const COUNTRY_REGION = new Map<string, { country: string; region: Region }>();
for (const region of REGIONS) {
  for (const country of COUNTRIES_BY_REGION[region]) COUNTRY_REGION.set(normaliseKey(country), { country, region });
}

/** Every country we know, A–Z (for the form's suggestions). */
export const KNOWN_COUNTRIES = [...COUNTRY_REGION.values()].map((c) => c.country).sort();

const titleCase = (s: string) =>
  s.trim().replace(/\s+/g, " ").replace(/(^|[\s-])(\p{Ll})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());

/** "spain" → "Spain", "USA" → "United States". Unknown countries are just tidied up. */
export function canonicalCountry(input: string): string {
  const key = normaliseKey(input);
  const alias = COUNTRY_ALIASES[key];
  if (alias) return alias;
  return COUNTRY_REGION.get(key)?.country ?? titleCase(input);
}

export function regionForCountry(country: string | null | undefined): Region | null {
  if (!country) return null;
  return COUNTRY_REGION.get(normaliseKey(canonicalCountry(country)))?.region ?? null;
}

/** Barcelona → Spain / Europe. Returns null for cities we don't know. */
export function guessLocation(city: string | null | undefined): { country: string; region: Region } | null {
  if (!city) return null;
  const country = CITY_COUNTRY[normaliseKey(city)];
  if (!country) return null;
  return { country, region: regionForCountry(country)! };
}

/** Known city names (lower case), used to spot a city in a concierge request. */
export const KNOWN_CITY_NAMES = Object.keys(CITY_COUNTRY);

// Local and English names of the same city ("Lisboa" = "Lisbon"), so a search for one finds the other.
const CITY_ALIASES: string[][] = [
  ["lisbon", "lisboa"], ["seville", "sevilla"], ["rome", "roma"], ["milan", "milano"], ["florence", "firenze"],
  ["naples", "napoli"], ["venice", "venezia"], ["turin", "torino"], ["munich", "munchen", "muenchen"], ["cologne", "koln", "koeln"],
  ["vienna", "wien"], ["prague", "praha"], ["warsaw", "warszawa"], ["krakow", "cracow"], ["copenhagen", "kobenhavn"],
  ["brussels", "bruxelles", "brussel"], ["athens", "athina"], ["geneva", "geneve"], ["zurich"], ["the hague", "den haag"],
  ["new york", "new york city", "nyc", "manhattan"], ["mexico city", "ciudad de mexico", "cdmx"], ["sao paulo"],
  ["marrakech", "marrakesh"], ["san sebastian", "donostia"], ["vitoria", "vitoria-gasteiz"], ["a coruna", "la coruna"],
];

const cityKey = (s: string) => normaliseKey(s).replace(/[^a-z0-9 -]/g, "").trim();

/** All the names a city goes by ("Lisbon" → lisbon, lisboa). */
export function cityNames(city: string): string[] {
  const key = cityKey(city);
  return CITY_ALIASES.find((group) => group.includes(key)) ?? [key];
}

/** Same city, ignoring accents, capitals and local vs English names: sameCity("Lisboa", "Lisbon") → true. */
export function sameCity(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  return cityNames(a).includes(cityKey(b));
}

/**
 * Is a place (e.g. a Google result) really in this city? Its city must match, or its address must name the city.
 * "Otoro, Miami Beach" is not in Atlanta, even if Google found it when searching "Otoro in Atlanta".
 */
export function isInCity(place: { city: string; address?: string | null }, city: string): boolean {
  if (sameCity(place.city, city)) return true;
  const address = ` ${cityKey(place.address ?? "").replace(/[^a-z0-9]+/g, " ")} `;
  return cityNames(city).some((name) => address.includes(` ${name.replace(/[^a-z0-9]+/g, " ")} `));
}

export function formatLocation(p: { city: string; country: string | null }) {
  return p.country ? `${p.city}, ${p.country}` : p.city;
}

// ---------- The cascading Region → Country → City filter ----------

export type LocationSelection = { region?: string; country?: string; city?: string };
export type LocationChip = { value: string; count: number };

const same = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a && b && a.toLowerCase() === b.toLowerCase());

/**
 * Tidy up what's selected:
 *  • a child that doesn't belong to its parent is dropped (Region "Asia" + Country "Spain" → just "Asia");
 *  • picking a child fills in its parents (Country "Spain" → Region "Europe"), so the rows stay in sync.
 * Unknown values are ignored, and the spelling is taken from your saved places.
 */
export function resolveLocationSelection(locations: PlaceLocation[], sel: LocationSelection): LocationSelection {
  let pool = locations;
  const out: LocationSelection = {};

  const region = pool.find((l) => same(l.region, sel.region))?.region;
  if (region) {
    out.region = region;
    pool = pool.filter((l) => same(l.region, region));
  }

  const countryMatch = pool.find((l) => same(l.country, sel.country));
  if (countryMatch?.country) {
    out.country = countryMatch.country;
    if (!out.region && countryMatch.region) out.region = countryMatch.region;
    pool = pool.filter((l) => same(l.country, out.country));
  }

  const cityMatch = pool.find((l) => same(l.city, sel.city));
  if (cityMatch) {
    out.city = cityMatch.city;
    if (!out.country && cityMatch.country) out.country = cityMatch.country;
    if (!out.region && cityMatch.region) out.region = cityMatch.region;
  }
  return out;
}

function countBy(locations: PlaceLocation[], key: (l: PlaceLocation) => string | null): LocationChip[] {
  const totals = new Map<string, LocationChip>();
  for (const l of locations) {
    const value = key(l);
    if (!value) continue;
    const id = value.toLowerCase();
    const chip = totals.get(id) ?? { value, count: 0 };
    chip.count += l.count;
    totals.set(id, chip);
  }
  return [...totals.values()].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/** The three filter rows. Each row only lists what fits the rows above it. */
export function buildLocationFilters(locations: PlaceLocation[], requested: LocationSelection) {
  const selection = resolveLocationSelection(locations, requested);
  const inRegion = selection.region ? locations.filter((l) => same(l.region, selection.region)) : locations;
  const inCountry = selection.country ? inRegion.filter((l) => same(l.country, selection.country)) : inRegion;
  return {
    selection,
    regions: countBy(locations, (l) => l.region),
    countries: countBy(inRegion, (l) => l.country),
    cities: countBy(inCountry, (l) => l.city),
    /** Places saved before countries existed whose city we couldn't recognise. */
    unsorted: locations.filter((l) => !l.region || !l.country).reduce((n, l) => n + l.count, 0),
  };
}
