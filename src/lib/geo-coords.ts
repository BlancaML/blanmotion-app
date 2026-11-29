// Map coordinates (latitude, longitude) for the /places map: no geocoding service, no API key.
// Countries use a central point; cities use their centre. Places in a city we don't know
// are drawn at their country's point instead.

import type { SavedPlace } from "./data/types";
import { canonicalCountry, formatLocation } from "./geo";

export type LatLng = [number, number];

const key = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/\s+/g, " ");

const COUNTRY_COORDS: Record<string, LatLng> = {
  // Europe
  spain: [40.2, -3.6], portugal: [39.6, -8.0], france: [46.6, 2.4], italy: [42.8, 12.6], "united kingdom": [54.0, -2.4],
  ireland: [53.3, -8.0], germany: [51.1, 10.4], netherlands: [52.2, 5.5], belgium: [50.6, 4.6], switzerland: [46.8, 8.2],
  austria: [47.6, 14.1], greece: [39.3, 22.0], denmark: [56.0, 9.5], sweden: [62.0, 15.5], norway: [61.5, 9.0],
  finland: [63.5, 26.5], iceland: [64.9, -18.6], poland: [52.1, 19.4], czechia: [49.8, 15.5], hungary: [47.2, 19.4],
  croatia: [45.1, 15.6], estonia: [58.7, 25.5], georgia: [42.2, 43.5],
  // North America
  "united states": [39.5, -98.4], canada: [56.5, -100.0],
  // Latin America
  mexico: [23.6, -102.5], brazil: [-10.8, -52.9], argentina: [-35.4, -65.2], chile: [-33.5, -70.9], peru: [-9.2, -75.0],
  colombia: [4.1, -73.1], cuba: [21.6, -79.0], "costa rica": [9.9, -84.1], uruguay: [-32.8, -56.0],
  // Asia
  japan: [36.5, 138.3], china: [35.0, 104.0], "south korea": [36.4, 127.9], thailand: [15.1, 101.0], vietnam: [16.0, 107.8],
  singapore: [1.35, 103.82], indonesia: [-2.5, 117.5], india: [22.4, 79.0], malaysia: [3.8, 102.1], philippines: [12.5, 122.0],
  "hong kong": [22.32, 114.17], taiwan: [23.7, 121.0],
  // Middle East & Africa
  morocco: [31.8, -6.9], egypt: [26.7, 30.8], "south africa": [-29.0, 24.6], kenya: [0.3, 37.9], tanzania: [-6.3, 34.8],
  "united arab emirates": [24.3, 54.3], israel: [31.4, 34.9], jordan: [31.2, 36.5], qatar: [25.3, 51.2], tunisia: [34.0, 9.4],
  // Oceania
  australia: [-25.7, 134.5], "new zealand": [-41.5, 172.8], fiji: [-17.8, 178.1],
};

const CITY_COORDS: Record<string, LatLng> = {
  barcelona: [41.39, 2.17], madrid: [40.42, -3.70], valencia: [39.47, -0.38], seville: [37.39, -5.99], sevilla: [37.39, -5.99],
  malaga: [36.72, -4.42], bilbao: [43.26, -2.93], "san sebastian": [43.32, -1.98], palma: [39.57, 2.65], granada: [37.18, -3.60],
  marbella: [36.51, -4.88], leon: [42.60, -5.57], "vitoria-gasteiz": [42.85, -2.67], vitoria: [42.85, -2.67],
  tallinn: [59.44, 24.75], krakow: [50.06, 19.94], warsaw: [52.23, 21.01], mestia: [43.05, 42.73], tbilisi: [41.72, 44.79],
  lisbon: [38.72, -9.14], lisboa: [38.72, -9.14], porto: [41.15, -8.61], sintra: [38.80, -9.38],
  paris: [48.86, 2.35], lyon: [45.76, 4.84], marseille: [43.30, 5.37],
  london: [51.51, -0.13], edinburgh: [55.95, -3.19], manchester: [53.48, -2.24], dublin: [53.35, -6.26],
  rome: [41.90, 12.50], milan: [45.46, 9.19], florence: [43.77, 11.26], venice: [45.44, 12.32], naples: [40.85, 14.27],
  "cinque terre": [44.13, 9.71], dolomites: [46.41, 11.84],
  berlin: [52.52, 13.40], munich: [48.14, 11.58], amsterdam: [52.37, 4.90], brussels: [50.85, 4.35], vienna: [48.21, 16.37],
  zurich: [47.38, 8.54], geneva: [46.20, 6.14], zermatt: [46.02, 7.75], prague: [50.08, 14.44], budapest: [47.50, 19.04],
  copenhagen: [55.68, 12.57], stockholm: [59.33, 18.07], oslo: [59.91, 10.75], helsinki: [60.17, 24.94],
  reykjavik: [64.15, -21.94], athens: [37.98, 23.73], dubrovnik: [42.65, 18.09], "plitvice lakes": [44.88, 15.62],
  bled: [46.37, 14.11], montserrat: [41.59, 1.84], "costa brava": [41.85, 3.13], "picos de europa": [43.20, -4.85],
  "new york": [40.71, -74.01], "new york city": [40.71, -74.01], nyc: [40.71, -74.01], "san francisco": [37.77, -122.42],
  "los angeles": [34.05, -118.24], chicago: [41.88, -87.63], miami: [25.76, -80.19], boston: [42.36, -71.06],
  toronto: [43.65, -79.38], vancouver: [49.28, -123.12], montreal: [45.50, -73.57], banff: [51.18, -115.57], whistler: [50.12, -122.95],
  "mexico city": [19.43, -99.13], "buenos aires": [-34.60, -58.38], "rio de janeiro": [-22.91, -43.17], "sao paulo": [-23.55, -46.63],
  lima: [-12.05, -77.04], cusco: [-13.53, -71.97], patagonia: [-50.94, -73.41],
  tokyo: [35.68, 139.69], kyoto: [35.01, 135.77], osaka: [34.69, 135.50], seoul: [37.57, 126.98], bangkok: [13.76, 100.50],
  singapore: [1.35, 103.82], "hong kong": [22.32, 114.17], hanoi: [21.03, 105.85], bali: [-8.41, 115.19],
  delhi: [28.61, 77.21], "new delhi": [28.61, 77.21], jaipur: [26.91, 75.79],
  marrakech: [31.63, -7.99], cairo: [30.04, 31.24], "cape town": [-33.92, 18.42], dubai: [25.20, 55.27],
  sydney: [-33.87, 151.21], melbourne: [-37.81, 144.96], auckland: [-36.85, 174.76], queenstown: [-45.03, 168.66],
};

export function countryCoords(country: string | null | undefined): LatLng | null {
  if (!country) return null;
  return COUNTRY_COORDS[key(canonicalCountry(country))] ?? null;
}

export function cityCoords(city: string | null | undefined): LatLng | null {
  if (!city) return null;
  return CITY_COORDS[key(city)] ?? null;
}

/** A city's point, or (if we don't know the city) its country's point. */
export function placeCoords(p: { city: string; country: string | null }): LatLng | null {
  return cityCoords(p.city) ?? countryCoords(p.country);
}

export type MapPlace = { id: number; name: string; icon: string; status: SavedPlace["status"] };
/** One marker per city, listing the places saved there. */
export type MapCity = { label: string; city: string; country: string | null; at: LatLng; places: MapPlace[] };
/** One bubble per country, sized by how many places you've saved there. */
export type MapCountry = { country: string; at: LatLng; count: number };

export function buildMapData(places: (Pick<SavedPlace, "id" | "name" | "city" | "country" | "status"> & { icon: string })[]) {
  const cities = new Map<string, MapCity>();
  const countries = new Map<string, MapCountry>();
  for (const p of places) {
    const at = placeCoords(p);
    if (!at) continue;
    const cityKey = `${key(p.city)}|${key(p.country ?? "")}`;
    const city = cities.get(cityKey) ?? { label: formatLocation(p), city: p.city, country: p.country, at, places: [] };
    city.places.push({ id: p.id, name: p.name, icon: p.icon, status: p.status });
    cities.set(cityKey, city);
    const countryAt = p.country ? countryCoords(p.country) : null;
    if (p.country && countryAt) {
      const c = countries.get(key(p.country)) ?? { country: p.country, at: countryAt, count: 0 };
      c.count++;
      countries.set(key(p.country), c);
    }
  }
  return { cities: [...cities.values()], countries: [...countries.values()].sort((a, b) => b.count - a.count) };
}
