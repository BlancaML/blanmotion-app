"use client";

// Recipe cards (time, difficulty, "4/5 on hand") and the recipe drawer with ingredients,
// steps, "Add Meal to Planner" and "Add Ingredients to Grocery List".

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { addGroceriesAction, addMealToPlannerAction } from "@/app/(app)/recommendations/actions";
import type { FormState } from "@/app/(app)/action-helpers";
import { inFridge, ingredientKey, matchRecipe, totalMinutes, type Recipe } from "@/lib/recipes";
import { SubmitButton } from "./SubmitButton";

const DIFFICULTY_STYLE: Record<Recipe["difficulty"], string> = {
  Easy: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  Medium: "bg-amber-50 text-amber-800 ring-amber-200",
  Hard: "bg-rose-50 text-rose-700 ring-rose-200",
};

const pill = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1";

export function RecipeBadges({ recipe }: { recipe: Recipe }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <span className={`${pill} bg-white text-stone-700 ring-stone-200`}>⏱ {totalMinutes(recipe)} min</span>
      <span className={`${pill} ${DIFFICULTY_STYLE[recipe.difficulty]}`}>{recipe.difficulty}</span>
      {recipe.tag && <span className={`${pill} bg-white text-stone-500 ring-stone-200`}>{recipe.tag}</span>}
      {recipe.source === "ai" && <span className={`${pill} bg-violet-50 text-violet-700 ring-violet-200`}>✨ AI recipe</span>}
      {recipe.source === "quick" && <span className={`${pill} bg-sky-50 text-sky-700 ring-sky-200`}>🧺 From your fridge</span>}
    </div>
  );
}

export function FridgeMatchBadge({ recipe, fridge }: { recipe: Recipe; fridge: string[] }) {
  if (fridge.length === 0) return null;
  const match = matchRecipe(recipe, fridge);
  if (match.onHand === 0) return null;
  const good = match.missing.length <= 2;
  return (
    <p className={`text-xs ${good ? "text-emerald-700" : "text-stone-500"}`}>
      <span className="font-semibold">✓ {match.onHand}/{match.total} ingredients on hand</span>
      {match.missing.length > 0 && match.missing.length <= 2 && <span className="text-stone-500"> · missing {match.missing.join(", ")}</span>}
    </p>
  );
}

/** A clickable recipe card. `corner` is an optional extra (like the ♥ button). */
export function RecipeCard({
  recipe,
  fridge,
  today,
  corner,
  highlight = false,
}: {
  recipe: Recipe;
  fridge: string[];
  today: string;
  corner?: ReactNode;
  highlight?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li
      className={`group relative flex flex-col rounded-2xl border bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
        highlight ? "border-emerald-200 ring-1 ring-emerald-100" : "border-stone-200"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={() => setOpen(true)} className="text-left">
          <h3 className="text-sm font-semibold text-stone-900 group-hover:text-emerald-800">
            {recipe.title}
            {/* Makes the whole card clickable without nesting buttons. */}
            <span className="absolute inset-0 rounded-2xl" aria-hidden />
          </h3>
        </button>
        {corner && <div className="relative z-10">{corner}</div>}
      </div>
      <p className="mt-1 flex-1 text-sm text-stone-500">{recipe.description}</p>
      <div className="mt-3 space-y-2">
        <RecipeBadges recipe={recipe} />
        <FridgeMatchBadge recipe={recipe} fridge={fridge} />
      </div>
      <p className="mt-3 text-xs font-medium text-emerald-700">View recipe →</p>
      {open && <RecipeDrawer recipe={recipe} fridge={fridge} today={today} onClose={() => setOpen(false)} />}
    </li>
  );
}

function Status({ state }: { state: FormState }) {
  if (!state) return null;
  return (
    <p role="status" className={`text-xs ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
      {state.ok ? "✅ " : ""}
      {state.message}
    </p>
  );
}

export function RecipeDrawer({ recipe, fridge, today, onClose }: { recipe: Recipe; fridge: string[]; today: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [plannerState, addMeal] = useActionState<FormState, FormData>(addMealToPlannerAction, null);
  const [groceryState, addGroceries] = useActionState<FormState, FormData>(addGroceriesAction, null);
  const keys = fridge.map(ingredientKey);
  const match = matchRecipe(recipe, fridge);
  const json = JSON.stringify(recipe);

  // Open as a real modal: focus is trapped inside, Escape closes it, the page behind can't be clicked.
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      aria-labelledby={`recipe-${recipe.id}`}
      className="fixed inset-y-0 right-0 left-auto m-0 h-full max-h-none w-full max-w-lg overflow-y-auto bg-[#fbfaf8] p-0 text-stone-800 shadow-2xl backdrop:bg-stone-900/40 backdrop:backdrop-blur-[1px]"
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-stone-200 bg-[#fbfaf8]/95 px-6 py-4 backdrop-blur">
        <div>
          <p className="text-[11px] font-semibold tracking-wide text-emerald-700 uppercase">Recipe</p>
          <h2 id={`recipe-${recipe.id}`} className="text-xl font-semibold text-stone-900">{recipe.title}</h2>
        </div>
        <button type="button" onClick={() => dialog.current?.close()} className="rounded-lg p-2 text-stone-500 hover:bg-stone-200/60" aria-label="Close recipe">
          ✕
        </button>
      </div>

      <div className="space-y-6 px-6 py-5">
        <p className="text-sm text-stone-600">{recipe.description}</p>

        <dl className="grid grid-cols-4 gap-2 text-center">
          {[
            ["Prep", `${recipe.prepMinutes} min`],
            ["Cook", `${recipe.cookMinutes} min`],
            ["Total", `${totalMinutes(recipe)} min`],
            ["Serves", String(recipe.servings)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-stone-200 bg-white px-2 py-2.5">
              <dt className="text-[10px] font-medium tracking-wide text-stone-400 uppercase">{label}</dt>
              <dd className="text-sm font-semibold text-stone-800 tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <RecipeBadges recipe={recipe} />

        <section>
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-stone-800">Ingredients</h3>
            {fridge.length > 0 && <span className="text-xs text-stone-500">{match.onHand}/{match.total} in your fridge</span>}
          </div>
          <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white">
            {recipe.ingredients.map((ing) => {
              const have = !ing.staple && inFridge(ing, keys);
              return (
                <li key={`${ing.name}-${ing.quantity}`} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className={ing.staple ? "text-stone-400" : "text-stone-700"}>
                    <span aria-hidden className={`mr-2 inline-block w-4 ${have ? "text-emerald-600" : "text-stone-300"}`}>{have ? "✓" : "•"}</span>
                    {ing.name}
                    {have && <span className="sr-only"> (in your fridge)</span>}
                  </span>
                  <span className="shrink-0 text-xs text-stone-500 tabular-nums">{ing.quantity}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold text-stone-800">Steps</h3>
          <ol className="space-y-3">
            {recipe.steps.map((step, n) => (
              <li key={n} className="flex gap-3 text-sm text-stone-700">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-semibold text-white">{n + 1}</span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
          <form action={addMeal} className="space-y-2">
            <input type="hidden" name="recipe" value={json} />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label" htmlFor={`cook-date-${recipe.id}`}>Cook on</label>
                <input id={`cook-date-${recipe.id}`} name="date" type="date" required defaultValue={today} className="field" />
              </div>
              <div>
                <label className="label" htmlFor={`cook-time-${recipe.id}`}>At</label>
                <input id={`cook-time-${recipe.id}`} name="time" type="time" required defaultValue="19:30" className="field" />
              </div>
            </div>
            <SubmitButton pendingLabel="Adding…" className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
              🗓️ Add Meal to Planner
            </SubmitButton>
            <Status state={plannerState} />
          </form>
          <form action={addGroceries} className="space-y-2">
            <input type="hidden" name="recipe" value={json} />
            <input type="hidden" name="date" value={today} />
            <SubmitButton pendingLabel="Adding…" className="w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50">
              🛒 Add {fridge.length ? "Missing " : ""}Ingredients to Grocery List
            </SubmitButton>
            <Status state={groceryState} />
          </form>
        </section>
      </div>
    </dialog>
  );
}
