// The /places address remembers what you're looking at, e.g.
// /places?view=wishlist&region=Europe&country=Spain&city=Barcelona&cat=restaurant&min=4

export type PlaceFilterValues = {
  view?: string;
  region?: string;
  country?: string;
  city?: string;
  cat?: string;
  min?: string;
};

export function placesHref(values: PlaceFilterValues) {
  const qs = new URLSearchParams(Object.entries(values).filter(([, v]) => v) as [string, string][]).toString();
  return qs ? `/places?${qs}` : "/places";
}
