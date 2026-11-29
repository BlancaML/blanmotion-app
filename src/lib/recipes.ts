// Recipes for Ideas: a built-in catalogue (works with no AI key), fridge matching,
// and the validator for recipes written by an AI. Plain data and functions, safe in the browser too.

export type Difficulty = "Easy" | "Medium" | "Hard";

export type RecipeIngredient = {
  name: string; // "chicken thighs"
  quantity: string; // "500 g"
  key?: string; // what to look for in the fridge, e.g. "chicken" (worked out from the name if missing)
  staple?: boolean; // salt, oil… assumed to be in every kitchen, not counted
};

export type Recipe = {
  id: string;
  title: string;
  description: string;
  tag: string;
  prepMinutes: number;
  cookMinutes: number;
  difficulty: Difficulty;
  servings: number;
  ingredients: RecipeIngredient[];
  steps: string[];
  /** catalog = built-in recipe book, ai = written by an AI, quick = built on the spot from your fridge (no AI). */
  source: "catalog" | "ai" | "quick";
};

const i = (quantity: string, name: string, key?: string): RecipeIngredient => ({ name, quantity, key });
const staple = (quantity: string, name: string): RecipeIngredient => ({ name, quantity, staple: true });
const SALT = staple("to taste", "salt and black pepper");
const OIL = staple("2 tbsp", "olive oil");

type CatalogRecipe = Omit<Recipe, "source">;

export const RECIPES: CatalogRecipe[] = [
  {
    id: "sheet-pan-salmon",
    title: "Sheet-pan salmon & veggies",
    description: "One tray, 25 minutes: salmon, broccoli and sweet potato with lemon.",
    tag: "Quick",
    prepMinutes: 10,
    cookMinutes: 25,
    difficulty: "Easy",
    servings: 2,
    ingredients: [i("2 fillets", "salmon", "salmon"), i("1 head", "broccoli", "broccoli"), i("1 large", "sweet potato", "sweet potato"), i("1", "lemon", "lemon"), i("2 cloves", "garlic", "garlic"), OIL, SALT],
    steps: [
      "Heat the oven to 200 °C (fan 180 °C).",
      "Cut the sweet potato into 2 cm cubes, toss with half the oil, salt and pepper, and roast for 10 minutes.",
      "Cut the broccoli into florets and chop the garlic. Add both to the tray with the rest of the oil.",
      "Place the salmon on the tray, season, and add lemon slices on top.",
      "Roast for 12–15 minutes more, until the salmon flakes easily. Squeeze over the remaining lemon.",
    ],
  },
  {
    id: "chickpea-spinach-curry",
    title: "Chickpea & spinach curry",
    description: "Creamy coconut curry that's even better as tomorrow's lunch.",
    tag: "Vegetarian",
    prepMinutes: 10,
    cookMinutes: 25,
    difficulty: "Easy",
    servings: 4,
    ingredients: [i("2 cans (800 g)", "chickpeas", "chickpea"), i("150 g", "spinach", "spinach"), i("1 can (400 ml)", "coconut milk", "coconut milk"), i("1 can (400 g)", "chopped tomatoes", "tomato"), i("1", "onion", "onion"), i("3 cloves", "garlic", "garlic"), i("1 thumb", "fresh ginger", "ginger"), i("2 tbsp", "curry powder", "curry powder"), i("300 g", "rice, to serve", "rice"), OIL, SALT],
    steps: [
      "Start the rice cooking according to the packet.",
      "Fry the chopped onion in the oil for 5 minutes until soft. Add the grated garlic and ginger and cook 1 minute.",
      "Stir in the curry powder for 30 seconds, then add the tomatoes and the drained chickpeas.",
      "Pour in the coconut milk and simmer for 15 minutes, stirring now and then.",
      "Stir in the spinach until it wilts, season, and serve with the rice.",
    ],
  },
  {
    id: "mediterranean-quinoa-bowl",
    title: "Mediterranean quinoa bowl",
    description: "Quinoa, cucumber, tomato, olives, feta and a lemon-herb dressing.",
    tag: "Meal prep",
    prepMinutes: 15,
    cookMinutes: 15,
    difficulty: "Easy",
    servings: 2,
    ingredients: [i("150 g", "quinoa", "quinoa"), i("1", "cucumber", "cucumber"), i("200 g", "cherry tomatoes", "tomato"), i("60 g", "olives", "olive"), i("100 g", "feta", "feta"), i("½", "red onion", "onion"), i("1", "lemon", "lemon"), i("1 small bunch", "parsley", "parsley"), OIL, SALT],
    steps: [
      "Rinse the quinoa and simmer it in twice its volume of salted water for 12–15 minutes. Drain and cool.",
      "Dice the cucumber, halve the tomatoes and finely slice the red onion.",
      "Whisk the lemon juice with the olive oil, chopped parsley, salt and pepper.",
      "Mix everything with the quinoa, then crumble the feta and add the olives on top.",
    ],
  },
  {
    id: "homemade-pizza",
    title: "Homemade pizza night",
    description: "Store-bought dough, your favourite toppings, 12 minutes in a hot oven.",
    tag: "Fun",
    prepMinutes: 15,
    cookMinutes: 12,
    difficulty: "Easy",
    servings: 2,
    ingredients: [i("1 ball (400 g)", "pizza dough", "pizza dough"), i("150 ml", "tomato passata", "tomato"), i("125 g", "mozzarella", "mozzarella"), i("a handful", "fresh basil", "basil"), i("to taste", "toppings (peppers, mushrooms, ham…)", "topping"), OIL, SALT],
    steps: [
      "Heat the oven as hot as it goes (240–250 °C) with a tray inside.",
      "Stretch the dough into a thin round on a floured sheet of baking paper.",
      "Spread the passata, season, then add torn mozzarella and your toppings.",
      "Slide onto the hot tray and bake 10–12 minutes until bubbling. Finish with basil and a drizzle of oil.",
    ],
  },
  {
    id: "red-lentil-soup",
    title: "Red lentil soup",
    description: "Lentils, carrot, cumin and a squeeze of lemon. Freezes well.",
    tag: "Budget",
    prepMinutes: 10,
    cookMinutes: 25,
    difficulty: "Easy",
    servings: 4,
    ingredients: [i("250 g", "red lentils", "lentil"), i("2", "carrots", "carrot"), i("1", "onion", "onion"), i("2 cloves", "garlic", "garlic"), i("2 tsp", "ground cumin", "cumin"), i("1.2 L", "vegetable stock", "stock"), i("1", "lemon", "lemon"), OIL, SALT],
    steps: [
      "Fry the chopped onion and carrots in the oil for 6 minutes.",
      "Add the garlic and cumin and cook 1 minute.",
      "Add the rinsed lentils and the stock. Simmer for 20 minutes until the lentils fall apart.",
      "Blend until smooth (or leave chunky), season, and finish with lemon juice.",
    ],
  },
  {
    id: "chicken-fajitas",
    title: "Chicken fajitas",
    description: "Peppers, onions and spiced chicken with warm tortillas.",
    tag: "Family",
    prepMinutes: 15,
    cookMinutes: 15,
    difficulty: "Easy",
    servings: 4,
    ingredients: [i("500 g", "chicken breast", "chicken"), i("2", "bell peppers", "pepper"), i("1", "red onion", "onion"), i("8", "tortillas", "tortilla"), i("2 tbsp", "fajita seasoning", "fajita seasoning"), i("1", "lime", "lime"), i("100 g", "sour cream", "sour cream"), OIL],
    steps: [
      "Slice the chicken, peppers and onion into thin strips.",
      "Toss the chicken with the seasoning and half the oil.",
      "Fry the chicken in a very hot pan for 6–8 minutes until cooked through. Set aside.",
      "Fry the peppers and onion for 5 minutes, return the chicken and squeeze over the lime.",
      "Warm the tortillas and serve with sour cream.",
    ],
  },
  {
    id: "shakshuka",
    title: "Shakshuka brunch",
    description: "Eggs poached in a spiced tomato and pepper sauce. Serve with bread.",
    tag: "Weekend",
    prepMinutes: 10,
    cookMinutes: 20,
    difficulty: "Easy",
    servings: 2,
    ingredients: [i("4", "eggs", "egg"), i("1 can (400 g)", "chopped tomatoes", "tomato"), i("1", "red bell pepper", "pepper"), i("1", "onion", "onion"), i("2 cloves", "garlic", "garlic"), i("1 tsp", "ground cumin", "cumin"), i("1 tsp", "paprika", "paprika"), i("50 g", "feta", "feta"), i("to serve", "crusty bread", "bread"), OIL, SALT],
    steps: [
      "Fry the sliced onion and pepper in the oil for 8 minutes until soft.",
      "Add the garlic, cumin and paprika and cook 1 minute, then add the tomatoes and simmer 8 minutes.",
      "Make 4 hollows and crack in the eggs. Cover and cook 5–7 minutes until the whites set.",
      "Crumble over the feta and serve with bread.",
    ],
  },
  {
    id: "pesto-pasta-peas",
    title: "Pesto pasta with peas",
    description: "Pasta, pesto, frozen peas and parmesan — dinner in 15 minutes.",
    tag: "Quick",
    prepMinutes: 5,
    cookMinutes: 12,
    difficulty: "Easy",
    servings: 2,
    ingredients: [i("200 g", "pasta", "pasta"), i("3 tbsp", "pesto", "pesto"), i("150 g", "frozen peas", "pea"), i("30 g", "parmesan", "parmesan"), i("½", "lemon", "lemon"), SALT],
    steps: [
      "Cook the pasta in well-salted boiling water. Add the peas for the last 3 minutes.",
      "Keep a mug of the pasta water, then drain.",
      "Stir in the pesto with a splash of pasta water until glossy.",
      "Finish with grated parmesan, lemon juice and black pepper.",
    ],
  },
  {
    id: "spinach-feta-omelette",
    title: "Spinach & feta omelette",
    description: "A fluffy omelette with wilted spinach and salty feta. Ready in 10 minutes.",
    tag: "Quick",
    prepMinutes: 5,
    cookMinutes: 6,
    difficulty: "Easy",
    servings: 1,
    ingredients: [i("3", "eggs", "egg"), i("1 handful", "spinach", "spinach"), i("40 g", "feta", "feta"), i("1 tsp", "butter", "butter"), SALT],
    steps: [
      "Beat the eggs with a pinch of salt and pepper.",
      "Melt the butter in a small pan, add the spinach and stir until wilted.",
      "Pour in the eggs and cook gently, pulling the edges to the middle, for 2–3 minutes.",
      "Crumble the feta over one half, fold, and slide onto a plate.",
    ],
  },
  {
    id: "zucchini-tomato-pasta",
    title: "Zucchini & tomato pasta",
    description: "Summer pasta with soft zucchini, burst tomatoes, garlic and parmesan.",
    tag: "Vegetarian",
    prepMinutes: 10,
    cookMinutes: 15,
    difficulty: "Easy",
    servings: 2,
    ingredients: [i("200 g", "pasta", "pasta"), i("2", "zucchini", "zucchini"), i("250 g", "cherry tomatoes", "tomato"), i("2 cloves", "garlic", "garlic"), i("30 g", "parmesan", "parmesan"), i("a few leaves", "basil", "basil"), OIL, SALT],
    steps: [
      "Cook the pasta in salted water.",
      "Meanwhile, fry the diced zucchini in the oil for 6 minutes until golden.",
      "Add the garlic and the tomatoes; cook until the tomatoes burst, about 5 minutes.",
      "Toss with the drained pasta, a splash of its water, parmesan and torn basil.",
    ],
  },
  {
    id: "chicken-fried-rice",
    title: "Chicken fried rice",
    description: "Use up leftover rice: chicken, egg, peas and soy sauce in one wok.",
    tag: "Leftovers",
    prepMinutes: 10,
    cookMinutes: 12,
    difficulty: "Easy",
    servings: 2,
    ingredients: [i("300 g", "cooked rice (ideally cold)", "rice"), i("250 g", "chicken breast", "chicken"), i("2", "eggs", "egg"), i("100 g", "frozen peas", "pea"), i("1", "carrot", "carrot"), i("3 tbsp", "soy sauce", "soy sauce"), i("2", "spring onions", "spring onion"), i("2 cloves", "garlic", "garlic"), staple("2 tbsp", "vegetable oil")],
    steps: [
      "Dice the chicken and carrot; slice the spring onions and garlic.",
      "Stir-fry the chicken in hot oil for 5 minutes, then add the carrot, peas and garlic for 2 minutes.",
      "Push everything aside, scramble the eggs in the space, then mix in.",
      "Add the rice and soy sauce and fry on high for 3 minutes. Top with spring onions.",
    ],
  },
  {
    id: "crispy-tofu-stir-fry",
    title: "Crispy tofu stir-fry",
    description: "Golden tofu with peppers and broccoli in a garlicky soy glaze.",
    tag: "Vegan",
    prepMinutes: 15,
    cookMinutes: 15,
    difficulty: "Medium",
    servings: 2,
    ingredients: [i("400 g", "firm tofu", "tofu"), i("1", "bell pepper", "pepper"), i("1 small head", "broccoli", "broccoli"), i("3 tbsp", "soy sauce", "soy sauce"), i("2 cloves", "garlic", "garlic"), i("1 thumb", "fresh ginger", "ginger"), i("1 tbsp", "cornstarch", "cornstarch"), i("200 g", "rice, to serve", "rice"), staple("2 tbsp", "vegetable oil")],
    steps: [
      "Press the tofu dry with a towel, cut into cubes and toss with the cornstarch.",
      "Fry the tofu in hot oil, turning, for 8 minutes until crisp. Set aside.",
      "Stir-fry the broccoli and sliced pepper for 4 minutes; add the garlic and ginger for 1 minute.",
      "Return the tofu, add the soy sauce with 2 tbsp water and toss until glossy. Serve with rice.",
    ],
  },
  {
    id: "avocado-egg-toast",
    title: "Avocado & egg toast",
    description: "Smashed avocado, a jammy egg and chilli flakes on crunchy toast.",
    tag: "Breakfast",
    prepMinutes: 5,
    cookMinutes: 7,
    difficulty: "Easy",
    servings: 1,
    ingredients: [i("2 slices", "sourdough bread", "bread"), i("1", "ripe avocado", "avocado"), i("2", "eggs", "egg"), i("½", "lemon", "lemon"), i("a pinch", "chilli flakes", "chilli"), SALT],
    steps: [
      "Boil the eggs for 6½ minutes, then cool them in cold water and peel.",
      "Toast the bread.",
      "Mash the avocado with lemon juice, salt and pepper and spread it on the toast.",
      "Halve the eggs on top and finish with chilli flakes.",
    ],
  },
  {
    id: "greek-chicken-traybake",
    title: "Greek chicken traybake",
    description: "Chicken, potatoes and peppers roasted with lemon and oregano, topped with feta.",
    tag: "Family",
    prepMinutes: 15,
    cookMinutes: 40,
    difficulty: "Easy",
    servings: 4,
    ingredients: [i("8", "chicken thighs", "chicken"), i("600 g", "potatoes", "potato"), i("2", "bell peppers", "pepper"), i("1", "red onion", "onion"), i("100 g", "feta", "feta"), i("1", "lemon", "lemon"), i("2 tsp", "dried oregano", "oregano"), OIL, SALT],
    steps: [
      "Heat the oven to 200 °C (fan 180 °C).",
      "Cut the potatoes into wedges and the peppers and onion into chunks.",
      "Toss everything with the chicken, oil, oregano, lemon juice, salt and pepper in a large tray.",
      "Roast for 40 minutes, turning once, until the chicken is golden and cooked through.",
      "Crumble over the feta and serve.",
    ],
  },
  {
    id: "salmon-rice-bowl",
    title: "Salmon rice bowl",
    description: "Soy-glazed salmon over rice with avocado, cucumber and sesame.",
    tag: "Healthy",
    prepMinutes: 10,
    cookMinutes: 20,
    difficulty: "Easy",
    servings: 2,
    ingredients: [i("2 fillets", "salmon", "salmon"), i("150 g", "rice", "rice"), i("1", "avocado", "avocado"), i("½", "cucumber", "cucumber"), i("3 tbsp", "soy sauce", "soy sauce"), i("1 tbsp", "sesame seeds", "sesame"), i("2", "spring onions", "spring onion"), staple("1 tbsp", "vegetable oil")],
    steps: [
      "Cook the rice according to the packet.",
      "Pan-fry the salmon skin-side down for 5 minutes, flip, add 2 tbsp soy sauce and cook 3 minutes more.",
      "Slice the avocado, cucumber and spring onions.",
      "Fill bowls with rice, flake the salmon on top, add the vegetables, the rest of the soy sauce and sesame seeds.",
    ],
  },
  {
    id: "stuffed-peppers",
    title: "Stuffed peppers",
    description: "Peppers filled with tomato rice, chickpeas and melting feta.",
    tag: "Vegetarian",
    prepMinutes: 20,
    cookMinutes: 35,
    difficulty: "Medium",
    servings: 4,
    ingredients: [i("4", "large bell peppers", "pepper"), i("150 g", "rice", "rice"), i("1 can (400 g)", "chickpeas", "chickpea"), i("1 can (400 g)", "chopped tomatoes", "tomato"), i("1", "onion", "onion"), i("100 g", "feta", "feta"), i("1 tsp", "smoked paprika", "paprika"), OIL, SALT],
    steps: [
      "Heat the oven to 190 °C. Cook the rice until just tender.",
      "Fry the chopped onion in oil for 5 minutes, add the paprika, tomatoes and chickpeas and simmer 5 minutes.",
      "Mix in the rice and half the feta. Season.",
      "Halve the peppers, remove the seeds, fill them and top with the remaining feta.",
      "Bake for 30–35 minutes until the peppers are soft.",
    ],
  },
  {
    id: "zucchini-risotto",
    title: "Zucchini & parmesan risotto",
    description: "Creamy risotto with grated zucchini and plenty of parmesan.",
    tag: "Comfort",
    prepMinutes: 10,
    cookMinutes: 30,
    difficulty: "Medium",
    servings: 2,
    ingredients: [i("180 g", "risotto rice (arborio)", "rice"), i("2", "zucchini", "zucchini"), i("50 g", "parmesan", "parmesan"), i("1", "onion", "onion"), i("900 ml", "hot vegetable stock", "stock"), i("20 g", "butter", "butter"), OIL, SALT],
    steps: [
      "Fry the finely chopped onion in oil for 5 minutes. Add the rice and stir for 1 minute.",
      "Add the stock a ladle at a time, stirring, letting each be absorbed — about 18 minutes.",
      "Stir in the grated zucchini for the last 5 minutes.",
      "Off the heat, beat in the butter and parmesan. Rest 2 minutes and serve.",
    ],
  },
  {
    id: "chickpea-tomato-salad",
    title: "Chickpea, tomato & feta salad",
    description: "No-cook, protein-packed salad for hot days or packed lunches.",
    tag: "No-cook",
    prepMinutes: 10,
    cookMinutes: 0,
    difficulty: "Easy",
    servings: 2,
    ingredients: [i("1 can (400 g)", "chickpeas", "chickpea"), i("250 g", "tomatoes", "tomato"), i("½", "cucumber", "cucumber"), i("80 g", "feta", "feta"), i("½", "red onion", "onion"), i("1", "lemon", "lemon"), i("1 small bunch", "parsley", "parsley"), OIL, SALT],
    steps: [
      "Drain and rinse the chickpeas.",
      "Chop the tomatoes and cucumber; finely slice the red onion and parsley.",
      "Dress with lemon juice, olive oil, salt and pepper.",
      "Crumble over the feta and toss gently.",
    ],
  },
];

export const toRecipe = (r: CatalogRecipe): Recipe => ({ ...r, source: "catalog" });

/** Look up a catalogue recipe by its title (meal ideas store the title). */
export function findCatalogRecipe(title: string): Recipe | null {
  const t = title.trim().toLowerCase();
  const found = RECIPES.find((r) => r.title.toLowerCase() === t);
  return found ? toRecipe(found) : null;
}

export const totalMinutes = (r: Pick<Recipe, "prepMinutes" | "cookMinutes">) => r.prepMinutes + r.cookMinutes;

// ---------- Fridge ----------

/** Quick-pick chips for "What's in my fridge", by category. */
export const FRIDGE_CHIPS: { category: string; icon: string; items: string[] }[] = [
  { category: "Proteins", icon: "🥩", items: ["Chicken", "Eggs", "Salmon", "Tofu", "Chickpeas", "Lentils"] },
  { category: "Produce", icon: "🥬", items: ["Spinach", "Tomatoes", "Avocado", "Zucchini", "Peppers", "Onion", "Garlic", "Lemon", "Broccoli", "Cucumber"] },
  { category: "Pantry & dairy", icon: "🧀", items: ["Pasta", "Rice", "Feta", "Parmesan", "Butter", "Bread", "Soy sauce", "Coconut milk"] },
];

const ALIASES: Record<string, string> = {
  courgette: "zucchini",
  courgettes: "zucchini",
  aubergine: "eggplant",
  capsicum: "pepper",
  "bell pepper": "pepper",
  "bell peppers": "pepper",
  "garbanzo beans": "chickpea",
  "chicken breast": "chicken",
  "chicken thighs": "chicken",
  "spaghetti": "pasta",
  "penne": "pasta",
  "scallion": "spring onion",
  "scallions": "spring onion",
};

/** "Tomatoes" → "tomato", "Courgettes" → "zucchini", "Chicken breast" → "chicken". */
export function ingredientKey(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (ALIASES[base]) return ALIASES[base];
  const singular = base
    .split(" ")
    .map((w) => (w.endsWith("oes") ? w.slice(0, -2) : w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.endsWith("s") && !w.endsWith("ss") && w.length > 3 ? w.slice(0, -1) : w))
    .join(" ");
  return ALIASES[singular] ?? singular;
}

const containsWord = (text: string, word: string) => ` ${text} `.includes(` ${word} `);

/** Is this ingredient in the fridge? Matches whole words both ways ("pepper" ↔ "bell pepper"). */
export function inFridge(ingredient: RecipeIngredient, fridgeKeys: string[]) {
  const key = ingredient.key ?? ingredientKey(ingredient.name);
  const name = ingredientKey(ingredient.name);
  return fridgeKeys.some((f) => f === key || containsWord(name, f) || containsWord(key, f) || containsWord(f, key));
}

export type RecipeMatch = { onHand: number; total: number; have: string[]; missing: string[]; canCook: boolean };

/** How much of a recipe you can make from your fridge. Staples (salt, oil…) don't count. */
export function matchRecipe(recipe: Pick<Recipe, "ingredients">, fridge: string[]): RecipeMatch {
  const keys = fridge.map(ingredientKey).filter(Boolean);
  const counted = recipe.ingredients.filter((ing) => !ing.staple);
  const have = counted.filter((ing) => inFridge(ing, keys)).map((ing) => ing.name);
  const missing = counted.filter((ing) => !inFridge(ing, keys)).map((ing) => ing.name);
  return { onHand: have.length, total: counted.length, have, missing, canCook: keys.length > 0 && have.length > 0 && missing.length <= 2 };
}

/** Catalogue recipes you can (almost) make right now: at most 2 things missing, best first. */
export function cookWithWhatIHave(fridge: string[], limit = 6) {
  return RECIPES.map((r) => ({ recipe: toRecipe(r), match: matchRecipe(r, fridge) }))
    .filter(({ match }) => match.canCook)
    .sort((a, b) => a.match.missing.length - b.match.missing.length || b.match.onHand - a.match.onHand || totalMinutes(a.recipe) - totalMinutes(b.recipe))
    .slice(0, limit);
}

// ---------- Recipes from an AI ----------

export const RECIPE_SCHEMA = {
  type: "object",
  properties: {
    recipes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string", description: "one appetising sentence" },
          tag: { type: "string", description: "one or two words, e.g. Quick, Vegetarian" },
          prepMinutes: { type: "integer" },
          cookMinutes: { type: "integer" },
          difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
          servings: { type: "integer" },
          ingredients: {
            type: "array",
            items: {
              type: "object",
              properties: { name: { type: "string" }, quantity: { type: "string" } },
              required: ["name", "quantity"],
              additionalProperties: false,
            },
          },
          steps: { type: "array", items: { type: "string" } },
        },
        required: ["title", "description", "tag", "prepMinutes", "cookMinutes", "difficulty", "servings", "ingredients", "steps"],
        additionalProperties: false,
      },
    },
  },
  required: ["recipes"],
  additionalProperties: false,
} as const;

const STAPLE_WORDS = ["salt", "black pepper", "olive oil", "vegetable oil", "oil", "water"];
const isStaple = (name: string) => STAPLE_WORDS.some((w) => ingredientKey(name) === w || ingredientKey(name).startsWith(`${w} `));

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const minutes = (v: unknown) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= 600 ? n : null;
};

export const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/** Never trust an AI (or a form) blindly: keep only complete, sensible recipes. */
export function validateRecipe(raw: unknown, source: Recipe["source"] = "ai"): Recipe | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = text(r.title, 80);
  const prep = minutes(r.prepMinutes);
  const cook = minutes(r.cookMinutes);
  const ingredients = (Array.isArray(r.ingredients) ? r.ingredients : [])
    .map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}))
    .map((x) => ({ name: text(x.name, 60), quantity: text(x.quantity, 30) || "to taste", key: text(x.key, 40) || undefined }))
    .filter((x) => x.name)
    .slice(0, 25)
    .map((x) => ({ ...x, staple: isStaple(x.name) || undefined }));
  const steps = (Array.isArray(r.steps) ? r.steps : []).map((s) => text(s, 400)).filter(Boolean).slice(0, 15);
  if (!title || prep === null || cook === null || ingredients.length < 2 || steps.length < 1) return null;
  const difficulty: Difficulty = r.difficulty === "Medium" || r.difficulty === "Hard" ? r.difficulty : "Easy";
  const servings = Math.round(Number(r.servings));
  return {
    id: typeof r.id === "string" && r.id ? r.id.slice(0, 80) : `${source}-${slug(title)}`,
    title,
    description: text(r.description, 200),
    tag: text(r.tag, 24) || (source === "ai" ? "AI idea" : "Recipe"),
    prepMinutes: prep,
    cookMinutes: cook,
    difficulty,
    servings: Number.isInteger(servings) && servings >= 1 && servings <= 12 ? servings : 2,
    ingredients,
    steps,
    source,
  };
}
