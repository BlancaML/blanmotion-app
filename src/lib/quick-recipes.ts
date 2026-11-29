// Quick everyday recipes built on the spot from whatever is in your fridge, with no AI and no internet.
// Used when the AI is off or fails, so "Suggest Recipes from My Fridge" never comes back empty.
//
// Each recipe uses just 1–4 of your ingredients plus pantry staples (olive oil, salt, pepper, water),
// following simple, reliable patterns: egg scrambles, toasts, pastas, bowls, salads and sautés.

import { ingredientKey, slug, type Recipe, type RecipeIngredient } from "./recipes";

type Kind = "egg" | "protein" | "veg" | "salad" | "pasta" | "grain" | "bread" | "cheese" | "sauce" | "other";

const KINDS: [Kind, string[]][] = [
  ["egg", ["egg"]],
  ["protein", ["chicken", "salmon", "tuna", "tofu", "chickpea", "lentil", "bean", "shrimp", "prawn", "beef", "pork", "turkey", "ham", "bacon", "halloumi", "tempeh", "cod", "sausage"]],
  ["salad", ["avocado", "cucumber", "lettuce", "rocket", "arugula", "tomato", "radish", "apple", "pear"]],
  ["veg", ["spinach", "zucchini", "pepper", "onion", "garlic", "broccoli", "mushroom", "carrot", "kale", "eggplant", "pea", "corn", "potato", "cauliflower", "leek", "asparagus", "cabbage", "green bean", "sweet potato", "spring onion"]],
  ["pasta", ["pasta", "spaghetti", "noodle", "gnocchi"]],
  ["grain", ["rice", "quinoa", "couscous", "bulgur", "oat"]],
  ["bread", ["bread", "toast", "tortilla", "wrap", "pita", "bagel"]],
  ["cheese", ["feta", "parmesan", "cheese", "mozzarella", "cheddar", "goat cheese", "ricotta", "yogurt", "butter", "cream"]],
  ["sauce", ["soy sauce", "coconut milk", "pesto", "tomato sauce", "curry paste", "miso", "tahini", "lemon", "lime", "herb"]],
];

const has = (key: string, word: string) => ` ${key} `.includes(` ${word} `) || key === word;

export function ingredientKind(name: string): Kind {
  const key = ingredientKey(name);
  // Longer matches first, so "soy sauce" is a sauce and "sweet potato" a vegetable.
  const all = KINDS.flatMap(([kind, words]) => words.map((w) => [kind, w] as const)).sort((a, b) => b[1].length - a[1].length);
  return all.find(([, w]) => has(key, w))?.[0] ?? "other";
}

type Item = { name: string; kind: Kind };

const STAPLES: RecipeIngredient[] = [
  { name: "olive oil", quantity: "2 tbsp", staple: true },
  { name: "salt and black pepper", quantity: "to taste", staple: true },
];

const QUANTITY: Record<Kind, string> = {
  egg: "3",
  protein: "250 g",
  veg: "2 handfuls",
  salad: "1–2",
  pasta: "200 g",
  grain: "150 g",
  bread: "2 slices",
  cheese: "40 g",
  sauce: "2 tbsp",
  other: "1 handful",
};

const lower = (s: string) => s.toLowerCase();
const list = (items: Item[]) =>
  items.length <= 1 ? lower(items[0]?.name ?? "") : `${items.slice(0, -1).map((i) => lower(i.name)).join(", ")} and ${lower(items.at(-1)!.name)}`;
/** "Spinach", "Spinach & Feta", "Spinach, Tomatoes & Feta". */
const titleList = (items: Item[]) =>
  items.length <= 2 ? items.map((i) => i.name).join(" & ") : `${items.slice(0, -1).map((i) => i.name).join(", ")} & ${items.at(-1)!.name}`;

type Template = {
  id: string;
  /** Built around one ingredient of one of these kinds (or null: a sauté / roast of whatever you have). */
  needs: Kind[] | null;
  /** Which other kinds it likes to add (in order of preference). */
  extras: Kind[];
  maxExtras: number;
  tag: string;
  prep: number;
  cook: number;
  title: (main: Item | null, extras: Item[]) => string;
  description: (all: Item[]) => string;
  steps: (main: Item | null, extras: Item[]) => string[];
};

const TEMPLATES: Template[] = [
  {
    id: "scramble",
    needs: ["egg"],
    extras: ["veg", "salad", "cheese", "protein", "other"],
    maxExtras: 2,
    tag: "Breakfast",
    prep: 5,
    cook: 6,
    title: (_m, ex) => (ex.length ? `${titleList(ex)} egg scramble` : "Soft scrambled eggs"),
    description: (all) => `Creamy scrambled eggs${all.length > 1 ? ` with ${list(all.slice(1))}` : ""}. Ready in 10 minutes.`,
    steps: (_m, ex) => [
      ex.length ? `Chop the ${list(ex)} into small pieces.` : "Crack the eggs into a bowl.",
      "Whisk the eggs with a pinch of salt and pepper.",
      ex.length ? `Warm the oil in a pan over medium heat and cook the ${list(ex)} for 2–3 minutes.` : "Warm the oil in a non-stick pan over low heat.",
      "Pour in the eggs and stir gently with a spatula until just set but still soft.",
      "Serve straight away, with toast if you have some.",
    ],
  },
  {
    id: "omelette",
    needs: ["egg"],
    extras: ["cheese", "veg", "salad", "other"],
    maxExtras: 2,
    tag: "Quick",
    prep: 5,
    cook: 8,
    title: (_m, ex) => (ex.length ? `${titleList(ex)} omelette` : "Simple folded omelette"),
    description: (all) => `A golden folded omelette${all.length > 1 ? ` with ${list(all.slice(1))}` : ""}.`,
    steps: (_m, ex) => [
      "Beat the eggs with a pinch of salt and pepper.",
      ex.length ? `Chop the ${list(ex)} and soften in a little olive oil for 2–3 minutes, then tip onto a plate.` : "Warm the olive oil in a non-stick pan over medium heat.",
      "Pour the eggs into the hot pan and swirl. As they set, pull the edges in with a spatula.",
      ex.length ? "Scatter the filling over one half, fold the omelette over and slide it onto a plate." : "Fold in half and slide onto a plate.",
    ],
  },
  {
    id: "boiled-eggs",
    needs: ["egg"],
    extras: ["salad"], // e.g. with avocado or tomatoes (not raw garlic)
    maxExtras: 1,
    tag: "Easy",
    prep: 2,
    cook: 7,
    title: (_m, ex) => (ex.length ? `Jammy eggs with ${titleList(ex)}` : "Jammy soft-boiled eggs"),
    description: (all) => `Soft-boiled eggs with runny-ish yolks${all.length > 1 ? `, served with ${list(all.slice(1))}` : ""}.`,
    steps: (_m, ex) => [
      "Bring a small pan of water to the boil.",
      "Lower in the eggs and simmer for 6½–7 minutes.",
      "Cool them in cold water for 1 minute, then peel and halve.",
      ex.length ? `Serve with the ${list(ex)}, a drizzle of olive oil, salt and pepper.` : "Season with olive oil, salt and pepper.",
    ],
  },
  {
    id: "toast",
    needs: ["bread"],
    extras: ["salad", "egg", "cheese", "veg", "protein", "other"],
    maxExtras: 2,
    tag: "Quick",
    prep: 5,
    cook: 5,
    title: (_m, ex) => (ex.length ? `${titleList(ex)} toast` : "Olive oil toast"),
    description: (all) => (all.length > 1 ? `Crispy toast topped with ${list(all.slice(1))}.` : "Crispy toast with a generous drizzle of olive oil."),
    steps: (_m, ex) => [
      "Toast the bread until golden.",
      ex.length ? `Meanwhile slice or mash the ${list(ex)} (cook any eggs or raw vegetables in a little oil first).` : "Drizzle generously with olive oil.",
      "Pile the topping onto the toast.",
      "Finish with olive oil, salt and pepper.",
    ],
  },
  {
    id: "pasta",
    needs: ["pasta"],
    extras: ["veg", "salad", "protein", "cheese", "sauce", "other"],
    maxExtras: 3,
    tag: "Weeknight",
    prep: 5,
    cook: 15,
    title: (_m, ex) => (ex.length ? `Pasta with ${titleList(ex)}` : "Olive oil & black pepper pasta"),
    description: (all) => (all.length > 1 ? `A simple pan pasta with ${list(all.slice(1))}.` : "Pasta tossed with olive oil and plenty of black pepper."),
    steps: (m, ex) => [
      `Cook the ${lower(m!.name)} in a large pot of salted boiling water until al dente. Keep a cup of the cooking water.`,
      ex.length ? `Meanwhile, chop the ${list(ex)} and cook in olive oil over medium heat for 5–6 minutes.` : "Warm plenty of olive oil and black pepper in a pan.",
      "Drain the pasta and toss it in the pan with a splash of the cooking water until glossy.",
      "Season with salt and pepper and serve.",
    ],
  },
  {
    id: "pasta-salad",
    needs: ["pasta"],
    extras: ["salad", "cheese", "veg", "protein", "other"],
    maxExtras: 3,
    tag: "Make ahead",
    prep: 10,
    cook: 12,
    title: (_m, ex) => (ex.length ? `${titleList(ex)} pasta salad` : "Simple olive oil pasta salad"),
    description: (all) => `A cold pasta salad${all.length > 1 ? ` with ${list(all.slice(1))}` : ""}, great for lunch boxes.`,
    steps: (m, ex) => [
      `Cook the ${lower(m!.name)} in salted boiling water, drain and rinse under cold water.`,
      ex.length ? `Chop the ${list(ex)} into small pieces.` : "Toss with plenty of olive oil so it doesn't stick.",
      "Mix everything with olive oil, salt and pepper.",
      "Eat now or keep in the fridge for up to 2 days.",
    ],
  },
  {
    id: "fried-rice",
    needs: ["grain"],
    extras: ["egg", "veg", "protein", "sauce", "other"],
    maxExtras: 3,
    tag: "Quick",
    prep: 5,
    cook: 10,
    title: (m, ex) => (ex.length ? `${titleList(ex)} fried ${lower(m!.name)}` : `Crispy fried ${lower(m!.name)}`),
    description: (all) => `Pan-fried ${list(all)}: best with leftovers.`,
    steps: (m, ex) => [
      `Cook the ${lower(m!.name)} (or use leftovers) and let it cool a little.`,
      ex.length ? `Chop the ${list(ex)} and stir-fry in hot olive oil for 3–4 minutes (scramble any eggs on one side of the pan).` : "Heat the olive oil in a wide pan until shimmering.",
      `Add the ${lower(m!.name)}, press it flat and let it crisp for 2 minutes before stirring.`,
      "Season with salt and pepper and serve hot.",
    ],
  },
  {
    id: "croutons",
    needs: ["bread"],
    extras: ["cheese", "salad", "other"],
    maxExtras: 1,
    tag: "Snack",
    prep: 5,
    cook: 10,
    title: (_m, ex) => (ex.length ? `Crispy croutons with ${titleList(ex)}` : "Crispy olive oil croutons"),
    description: (all) => `Golden pan-toasted bread cubes${all.length > 1 ? ` with ${list(all.slice(1))}` : ""}, for snacking or soups.`,
    steps: (m, ex) => [
      `Cut the ${lower(m!.name)} into bite-size cubes.`,
      "Toss with olive oil, salt and pepper.",
      "Toast in a pan over medium heat for 8–10 minutes, turning often, until golden and crunchy.",
      ex.length ? `Serve with the ${list(ex)}.` : "Eat warm, or keep for soups and salads.",
    ],
  },
  {
    id: "soup",
    needs: ["veg", "protein", "grain", "pasta", "bread", "other"],
    extras: ["veg", "protein", "grain", "other"],
    maxExtras: 2,
    tag: "Comfort",
    prep: 10,
    cook: 20,
    title: (m, ex) => `Simple ${list([m!, ...ex])} soup`,
    description: (all) => `A light, warming soup of ${list(all)} simmered in salted water and olive oil.`,
    steps: (m, ex) => [
      `Chop the ${list([m!, ...ex])}.`,
      "Warm the olive oil in a pot and cook everything for 3–4 minutes.",
      "Cover with water (about 750 ml), add salt and simmer for 15–20 minutes until tender.",
      "Blend part of it if you like it thicker, season with pepper and a drizzle of olive oil.",
    ],
  },
  {
    id: "bowl",
    needs: ["grain"],
    extras: ["protein", "egg", "veg", "salad", "sauce", "cheese", "other"],
    maxExtras: 3,
    tag: "Bowl",
    prep: 10,
    cook: 15,
    title: (m, ex) => (ex.length ? `${titleList(ex)} ${lower(m!.name)} bowl` : `Simple ${lower(m!.name)} bowl`),
    description: (all) => `A warm bowl of ${list(all)}.`,
    steps: (m, ex) => [
      `Rinse the ${lower(m!.name)} and simmer it in water with a pinch of salt until tender.`,
      ex.length ? `While it cooks, chop the ${list(ex)} and sauté in olive oil for 5–8 minutes (or keep any salad ingredients raw).` : "Fluff it up with a fork and drizzle with olive oil.",
      `Spoon the ${lower(m!.name)} into bowls and top with the rest.`,
      "Season with salt and pepper.",
    ],
  },
  {
    id: "salad",
    needs: ["salad", "other"],
    extras: ["salad", "protein", "cheese", "veg", "egg", "other", "sauce"],
    maxExtras: 3,
    tag: "Fresh",
    prep: 10,
    cook: 0,
    title: (m, ex) => `${titleList([m!, ...ex])} salad`,
    description: (all) => `A fresh, no-cook salad of ${list(all)}.`,
    steps: (m, ex) => [
      `Wash and chop the ${list([m!, ...ex])} into bite-size pieces (cook any eggs or proteins first).`,
      "Whisk olive oil with salt, pepper and a splash of water (or lemon, if you have it).",
      "Toss everything with the dressing and serve.",
    ],
  },
  {
    id: "saute",
    needs: null,
    extras: ["protein", "veg", "sauce", "salad", "cheese", "other"],
    maxExtras: 3,
    tag: "One pan",
    prep: 10,
    cook: 12,
    title: (_m, ex) => `Sautéed ${titleList(ex)}`,
    description: (all) => `A quick one-pan sauté of ${list(all)}.`,
    steps: (_m, ex) => [
      `Cut the ${list(ex)} into even pieces.`,
      "Heat the olive oil in a large pan over medium-high heat.",
      `Add the ${list(ex)} (anything that takes longest first) and cook, stirring, for 8–12 minutes until golden and cooked through.`,
      "Season with salt and pepper and serve on its own or with bread, rice or pasta.",
    ],
  },
  {
    id: "roast",
    needs: null,
    extras: ["veg", "protein", "salad", "cheese", "other"],
    maxExtras: 2,
    tag: "Oven",
    prep: 10,
    cook: 25,
    title: (_m, ex) => `Roasted ${titleList(ex)}`,
    description: (all) => `Simple oven-roasted ${list(all)} with olive oil, salt and pepper.`,
    steps: (_m, ex) => [
      "Heat the oven to 220°C (200°C fan).",
      `Cut the ${list(ex)} into chunks and toss with olive oil, salt and pepper on a tray.`,
      "Roast for 20–25 minutes, turning once, until golden at the edges.",
      "Serve warm.",
    ],
  },
];

/** What can be the star of a sauté or a roast (not avocado, lemon, butter or soy sauce on their own). */
const COOKABLE: Kind[] = ["protein", "veg", "other"];

function build(t: Template, main: Item | null, pool: Item[]): Recipe | null {
  const rest = pool.filter((i) => i !== main);
  const extras: Item[] = [];
  for (const kind of t.extras) {
    for (const item of rest) {
      if (extras.length >= t.maxExtras) break;
      if (item.kind === kind && !extras.includes(item)) extras.push(item);
    }
  }
  // "Sautéed …" / "Roasted …" need at least one real ingredient as the star.
  if (!main && !extras.some((e) => COOKABLE.includes(e.kind))) return null;
  const used = [...(main ? [main] : []), ...extras];
  const title = t.title(main, extras);
  return {
    id: `quick-${t.id}:${slug(title)}`,
    title,
    description: t.description(used),
    tag: t.tag,
    prepMinutes: t.prep,
    cookMinutes: t.cook,
    difficulty: "Easy",
    servings: 2,
    ingredients: [...used.map((i) => ({ name: lower(i.name), quantity: QUANTITY[i.kind] })), ...STAPLES],
    steps: t.steps(main, extras),
    source: "quick",
  };
}

/**
 * 3–4 simple recipes from your fridge (works from a single ingredient).
 * Each uses 1–4 of your ingredients plus olive oil, salt, pepper and water.
 */
export function quickRecipesFrom(fridge: string[], count = 4): Recipe[] {
  const seen = new Set<string>();
  const pool: Item[] = [];
  for (const name of fridge) {
    const clean = name.trim();
    const key = ingredientKey(clean);
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    pool.push({ name: clean.charAt(0).toUpperCase() + clean.slice(1), kind: ingredientKind(clean) });
  }
  if (pool.length === 0) return [];

  const out: Recipe[] = [];
  const titles = new Set<string>();
  const add = (r: Recipe | null) => {
    if (!r || out.length >= count) return;
    // The same dish with the same ingredients in another order ("peppers and chickpeas soup") counts once.
    const dish = r.id.split(":")[0];
    const signature = `${dish}|${r.ingredients.filter((i) => !i.staple).map((i) => i.name).sort().join(",")}`;
    if (titles.has(r.title.toLowerCase()) || titles.has(signature)) return;
    titles.add(r.title.toLowerCase());
    titles.add(signature);
    out.push(r);
  };

  // 1. Dishes built around a specific ingredient (eggs → scramble, bread → toast, pasta, rice → bowl, avocado → salad).
  // Round by round, so you get variety (a scramble, a pasta, a bowl…) before a second egg dish.
  const specific = TEMPLATES.filter((t) => t.needs);
  const byMain = pool.flatMap((main) => specific.filter((t) => t.needs!.includes(main.kind)).map((t) => ({ t, main })));
  const rounds: { t: Template; main: Item }[][] = [];
  const perMain = new Map<Item, number>();
  for (const pick of byMain) {
    const n = perMain.get(pick.main) ?? 0;
    perMain.set(pick.main, n + 1);
    (rounds[n] ??= []).push(pick);
  }
  for (const round of rounds) for (const { t, main } of round) add(build(t, main, pool));
  // 2. Sautés and roasts work with anything; rotate which ingredients lead, for variety.
  for (let shift = 0; shift < pool.length && out.length < count; shift++) {
    const rotated = [...pool.slice(shift), ...pool.slice(0, shift)];
    for (const t of TEMPLATES.filter((t) => !t.needs)) add(build(t, null, rotated));
  }
  // 3. Still fewer than 3 (e.g. only avocado, butter or soy sauce): pair them with a basic (bread, pasta, rice) so it's never empty.
  if (out.length < 3) {
    for (const [id, name, kind] of [["toast", "Bread", "bread"], ["pasta", "Pasta", "pasta"], ["bowl", "Rice", "grain"]] as const) {
      const base: Item = { name, kind };
      add(build(TEMPLATES.find((t) => t.id === id)!, base, [base, ...pool]));
    }
  }
  return out;
}
