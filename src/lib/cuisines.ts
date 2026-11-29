// Cuisines and the words that point to them, so "japanese restaurant" only finds Japanese places.
// Used by the concierge (Demo AI and to double-check real AI answers) and by the place catalogue.

export type Cuisine = { id: string; label: string; terms: string[] };

// Order matters: the first cuisine whose words appear in a request wins ("sushi" → Japanese, not seafood).
export const CUISINES: Cuisine[] = [
  { id: "japanese", label: "Japanese", terms: ["japanese", "sushi", "ramen", "izakaya", "yakitori", "omakase", "robata", "teppanyaki", "wagyu", "udon", "tempura"] },
  { id: "italian", label: "Italian", terms: ["italian", "pasta", "pizza", "pizzeria", "trattoria", "osteria", "risotto"] },
  { id: "indian", label: "Indian", terms: ["indian", "curry", "tandoori", "biryani"] },
  { id: "mexican", label: "Mexican", terms: ["mexican", "tacos", "taqueria"] },
  { id: "chinese", label: "Chinese", terms: ["chinese", "dim sum", "dumplings", "cantonese", "sichuan"] },
  { id: "thai", label: "Thai", terms: ["thai"] },
  { id: "korean", label: "Korean", terms: ["korean", "bibimbap"] },
  { id: "french", label: "French", terms: ["french", "bistro", "brasserie"] },
  { id: "vegetarian", label: "Vegetarian", terms: ["vegetarian", "vegan", "veggie", "plant-based"] },
  { id: "seafood", label: "Seafood", terms: ["seafood", "fish", "marisqueira", "oyster", "oysters", "prawns", "shellfish", "rice dishes", "paella"] },
  { id: "tapas", label: "Tapas / Spanish", terms: ["tapas", "spanish", "bravas", "catalan", "montaditos", "pintxos", "vermouth"] },
  { id: "portuguese", label: "Portuguese", terms: ["portuguese", "bacalhau", "petiscos", "fado"] },
  { id: "steak", label: "Steak / grill", terms: ["steak", "steakhouse", "asador", "grill"] },
  { id: "deli", label: "Deli", terms: ["deli", "delicatessen", "pastrami", "sandwiches"] },
];

const normalise = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const hasTerm = (text: string, term: string) => new RegExp(`(^|[^a-z])${term.replace(/[-]/g, "\\-")}([^a-z]|$)`).test(text);

/** "japanese restaurant for 5" → Japanese. Returns null when no cuisine is mentioned. */
export function detectCuisine(text: string): Cuisine | null {
  const t = normalise(text);
  return CUISINES.find((c) => c.terms.some((term) => hasTerm(t, term))) ?? null;
}

/** Does this place (name + notes / description) look like it serves this cuisine? */
export function matchesCuisine(text: string, cuisineId: string): boolean {
  const cuisine = CUISINES.find((c) => c.id === cuisineId);
  if (!cuisine) return true;
  const t = normalise(text);
  return cuisine.terms.some((term) => hasTerm(t, term));
}

export const getCuisine = (id: string | null | undefined) => CUISINES.find((c) => c.id === id) ?? null;
