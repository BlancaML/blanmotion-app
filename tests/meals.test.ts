// Weekly Ideas: recipes, "What's in my fridge", fresh ideas and adding meals / groceries.
// In-memory databases and fake AI replies only (no network).

import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SqliteStore } from "@/lib/data/sqlite";
import type { LlmClient } from "@/lib/integrations/llm/types";
import { LlmError } from "@/lib/integrations/llm/types";
import {
  RECIPES,
  cookWithWhatIHave,
  findCatalogRecipe,
  ingredientKey,
  matchRecipe,
  toRecipe,
  totalMinutes,
  validateRecipe,
} from "@/lib/recipes";
import { ensureUserSetup } from "@/lib/services/dashboard";
import { groceriesFor, mealToPlannerItem, moreMealIdeas, recipeFor, setFridgeItem, suggestFromFridge } from "@/lib/services/meals";

const USER = "test@example.com";
const OTHER = "other@example.com";

let store: SqliteStore;
beforeEach(async () => {
  store = new SqliteStore(":memory:");
  await ensureUserSetup(store, USER);
});
afterEach(() => store.close());

const aiRecipe = (title: string) => ({
  title,
  description: "A tasty idea.",
  tag: "Quick",
  prepMinutes: 10,
  cookMinutes: 15,
  difficulty: "Easy",
  servings: 2,
  ingredients: [
    { name: "eggs", quantity: "4" },
    { name: "spinach", quantity: "100 g" },
    { name: "olive oil", quantity: "1 tbsp" },
  ],
  steps: ["Whisk the eggs.", "Cook with the spinach."],
});

const fakeLlm = (answer: unknown, seen?: { prompt: string }[]): LlmClient => ({
  id: "gemini",
  label: "Gemini",
  generateJson: async (req) => {
    seen?.push({ prompt: req.prompt });
    if (answer instanceof Error) throw answer;
    return answer;
  },
});

describe("what's in my fridge (saved in the database)", () => {
  it("adds, ignores duplicates in any capitalisation, removes, and keeps users apart", async () => {
    expect(await store.listFridgeItems(USER)).toEqual([]);
    expect(await store.addFridgeItem(USER, "Eggs")).toBe(true);
    expect(await store.addFridgeItem(USER, "eggs")).toBe(false);
    await store.addFridgeItem(USER, "Spinach");
    await store.addFridgeItem(USER, "avocado");
    expect(await store.listFridgeItems(USER)).toEqual(["avocado", "Eggs", "Spinach"]);
    await store.removeFridgeItem(USER, "SPINACH");
    expect(await store.listFridgeItems(USER)).toEqual(["avocado", "Eggs"]);
    expect(await store.listFridgeItems(OTHER)).toEqual([]);
  });

  it("tidies typed ingredients and rejects junk", async () => {
    expect(await setFridgeItem(store, USER, "  mushrooms  ", true)).toEqual({ ok: true, name: "Mushrooms" });
    expect((await setFridgeItem(store, USER, "   ", true)).ok).toBe(false);
    expect((await setFridgeItem(store, USER, "123", true)).ok).toBe(false);
    await setFridgeItem(store, USER, "mushrooms", false);
    expect(await store.listFridgeItems(USER)).toEqual([]);
  });

  it("stays saved after closing and reopening the database, and old databases get the new parts", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dlh-fridge-"));
    const file = path.join(dir, "fridge.db");
    try {
      // An older database: recommendations without the recipe column, no fridge table.
      const old = new Database(file);
      old.exec(`CREATE TABLE recommendations (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, kind TEXT NOT NULL,
        title TEXT NOT NULL, description TEXT NOT NULL, tag TEXT, favorite INTEGER NOT NULL DEFAULT 0,
        shown INTEGER NOT NULL DEFAULT 0, last_shown_at TEXT)`);
      old.prepare("INSERT INTO recommendations (user_id, kind, title, description, shown) VALUES (?, 'meal', 'Red lentil soup', 'Old idea', 1)").run(USER);
      old.close();

      const first = new SqliteStore(file);
      await first.addFridgeItem(USER, "Chickpeas");
      const [meal] = await first.listRecommendations(USER, "meal");
      expect(meal).toMatchObject({ title: "Red lentil soup", recipe: null });
      expect(recipeFor(meal)?.steps.length).toBeGreaterThan(2); // found in the recipe book
      first.close();

      const again = new SqliteStore(file);
      expect(await again.listFridgeItems(USER)).toEqual(["Chickpeas"]);
      again.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("recipes", () => {
  it("every recipe in the book is complete: times, difficulty, quantities and steps", () => {
    expect(RECIPES.length).toBeGreaterThanOrEqual(15);
    for (const r of RECIPES) {
      expect(r.prepMinutes + r.cookMinutes).toBeGreaterThan(0);
      expect(["Easy", "Medium", "Hard"]).toContain(r.difficulty);
      expect(r.ingredients.length).toBeGreaterThanOrEqual(4);
      expect(r.ingredients.every((i) => i.quantity && i.name)).toBe(true);
      expect(r.steps.length).toBeGreaterThanOrEqual(3);
      expect(validateRecipe({ ...r }, "catalog")).not.toBeNull();
    }
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
  });

  it("new users' meal ideas all have a full recipe", async () => {
    const meals = await store.listRecommendations(USER, "meal");
    expect(meals.length).toBe(RECIPES.length);
    expect(meals.every((m) => recipeFor(m) !== null)).toBe(true);
    expect(totalMinutes(findCatalogRecipe("Sheet-pan salmon & veggies")!)).toBe(35);
  });

  it("understands ingredient names (plurals, aliases)", () => {
    expect(ingredientKey("Tomatoes")).toBe("tomato");
    expect(ingredientKey("Chickpeas")).toBe("chickpea");
    expect(ingredientKey("Courgettes")).toBe("zucchini");
    expect(ingredientKey("Eggs")).toBe("egg");
    expect(ingredientKey("Feta")).toBe("feta");
  });

  it("counts what's on hand and lists what's missing (salt, oil… don't count)", () => {
    const omelette = findCatalogRecipe("Spinach & feta omelette")!;
    expect(matchRecipe(omelette, ["Eggs", "Spinach", "Feta"])).toEqual({
      onHand: 3,
      total: 4,
      have: ["eggs", "spinach", "feta"],
      missing: ["butter"],
      canCook: true,
    });
    // "Peppers" in the fridge matches "bell peppers" in a recipe, but not the black pepper staple.
    const fajitas = findCatalogRecipe("Chicken fajitas")!;
    expect(matchRecipe(fajitas, ["Peppers", "Chicken"]).have).toEqual(["chicken breast", "bell peppers"]);
    expect(matchRecipe(omelette, []).canCook).toBe(false);
  });

  it("“Cook with what I have” shows recipes with at most 2 things missing, best first", () => {
    const fridge = ["Eggs", "Spinach", "Tomatoes", "Feta", "Pasta", "Onion", "Garlic"];
    const results = cookWithWhatIHave(fridge);
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => r.match.missing.length <= 2)).toBe(true);
    expect(results[0].recipe.title).toBe("Spinach & feta omelette");
    const missing = results.map((r) => r.match.missing.length);
    expect([...missing].sort((a, b) => a - b)).toEqual(missing);
  });

  it("checks recipes from an AI and marks staples", () => {
    expect(validateRecipe({ title: "Nothing", ingredients: [], steps: [] })).toBeNull();
    expect(validateRecipe({ ...aiRecipe("X"), prepMinutes: -5 })).toBeNull();
    const ok = validateRecipe({ ...aiRecipe("Green eggs"), difficulty: "Impossible", servings: 99 })!;
    expect(ok).toMatchObject({ title: "Green eggs", difficulty: "Easy", servings: 2, source: "ai", id: "ai-green-eggs" });
    expect(ok.ingredients.find((i) => i.name === "olive oil")?.staple).toBe(true);
  });
});

describe("Get More Recommendations", () => {
  it("without an AI, rotates the recipe book and keeps favourites", async () => {
    const before = (await store.listRecommendations(USER, "meal")).filter((m) => m.shown);
    await store.updateRecommendation(USER, before[0].id, { favorite: true });
    const result = await moreMealIdeas(store, USER);
    expect(result.source).toBe("catalog");
    const after = (await store.listRecommendations(USER, "meal")).filter((m) => m.shown);
    expect(after.map((m) => m.id)).not.toEqual(before.map((m) => m.id));
    expect((await store.listRecommendations(USER, "meal")).find((m) => m.id === before[0].id)?.favorite).toBe(true);
  });

  it("with an AI, adds new AI recipes (saved with the full recipe) and keeps favourites", async () => {
    const [fav] = (await store.listRecommendations(USER, "meal")).filter((m) => m.shown);
    await store.updateRecommendation(USER, fav.id, { favorite: true });
    const llm = fakeLlm({ recipes: [aiRecipe("Miso eggs"), aiRecipe("Spinach frittata"), { title: "broken" }] });
    const result = await moreMealIdeas(store, USER, { llm });
    expect(result).toEqual({ source: "ai", message: "Gemini wrote 2 new recipes for you." });
    const shown = (await store.listRecommendations(USER, "meal")).filter((m) => m.shown);
    expect(shown.map((m) => m.title)).toEqual(["Miso eggs", "Spinach frittata"]);
    expect(recipeFor(shown[0])).toMatchObject({ source: "ai", steps: ["Whisk the eggs.", "Cook with the spinach."] });
    expect((await store.listRecommendations(USER)).find((m) => m.id === fav.id)?.favorite).toBe(true);
  });

  it("if the AI fails, falls back to the recipe book with a friendly message", async () => {
    const llm = fakeLlm(new LlmError("other", "Gemini returned an error (HTTP 503)."));
    const result = await moreMealIdeas(store, USER, { llm });
    expect(result.source).toBe("catalog");
    expect(result.message).toBe("Gemini couldn't answer just now, so here are ideas from the built-in recipe book.");
    expect(result.message).not.toMatch(/HTTP|\d{3}/);
  });
});

describe("Suggest Recipes from My Fridge", () => {
  it("sends the fridge to the AI and returns its checked recipes", async () => {
    const seen: { prompt: string }[] = [];
    const result = await suggestFromFridge(["Eggs", "Spinach"], { llm: fakeLlm({ recipes: [aiRecipe("Eggs Florentine")] }, seen) });
    expect(result).toMatchObject({ ok: true, engine: "gemini", notice: null });
    expect(result.ok && result.recipes[0].title).toBe("Eggs Florentine");
    expect(seen[0].prompt).toContain("<fridge>\nEggs, Spinach\n</fridge>");
  });

  it("without an AI (or if it fails) uses the best matches from the recipe book", async () => {
    const plain = await suggestFromFridge(["Eggs", "Spinach", "Feta"]);
    expect(plain.ok && plain.recipes[0].title).toBe("Spinach & feta omelette");
    const failed = await suggestFromFridge(["Eggs", "Spinach", "Feta"], { llm: fakeLlm(new LlmError("auth", "nope")) });
    expect(failed.ok && failed.notice).toContain("didn't accept the API key");
    expect(await suggestFromFridge([])).toMatchObject({ ok: false });
  });
});

describe("adding meals and groceries to the planner", () => {
  const soup = toRecipe(RECIPES.find((r) => r.id === "red-lentil-soup")!);

  it("a meal becomes a Home Cooking item that lasts as long as the recipe", () => {
    const result = mealToPlannerItem(soup, { date: "2026-11-30", time: "19:00" });
    if (!result.ok) throw new Error(result.error);
    expect(result.value).toMatchObject({ title: "Cook: Red lentil soup", category: "meal", date: "2026-11-30", startTime: "19:00", endTime: "19:35" });
    expect(result.value.notes).toContain("250 g red lentils");
    expect(mealToPlannerItem(soup, { date: "soon", time: "19:00" }).ok).toBe(false);
  });

  it("the grocery list only has what's missing from the fridge", () => {
    const { value, items } = groceriesFor(soup, ["Onion", "Garlic", "Lemon"], "2026-11-30");
    expect(items).toEqual(["red lentils (250 g)", "carrots (2)", "ground cumin (2 tsp)", "vegetable stock (1.2 L)"]);
    expect(value).toMatchObject({ title: "Groceries for Red lentil soup", category: "groceries", date: "2026-11-30" });
    expect(groceriesFor(soup, [], "2026-11-30").items.length).toBe(7); // empty fridge → everything except staples
  });
});
