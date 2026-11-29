"use client";

// "What's in my fridge": tap chips (or type anything) to keep your fridge list, saved in the database.
// Below it, "Cook with what I have" shows recipes you can make now, and
// "Suggest Recipes from My Fridge" asks the AI (or the built-in recipe book) for tailored ideas.

import { useActionState, useOptimistic, useTransition } from "react";
import {
  addFridgeItemAction,
  moreMealsAction,
  setFridgeItemAction,
  suggestFromFridgeAction,
  type FridgeSuggestState,
} from "@/app/(app)/recommendations/actions";
import type { FormState } from "@/app/(app)/action-helpers";
import { readBrowserKey } from "@/lib/integrations/llm/browser-key";
import { FRIDGE_CHIPS, cookWithWhatIHave, ingredientKey } from "@/lib/recipes";
import { RecipeCard } from "./Recipes";
import { SubmitButton } from "./SubmitButton";

type Change = { name: string; inFridge: boolean };

export function FridgePanel({ fridge, today, provider }: { fridge: string[]; today: string; provider: string }) {
  const [, startTransition] = useTransition();
  // Show the change instantly; the server saves it in the background.
  const [items, applyChange] = useOptimistic(fridge, (current: string[], change: Change) =>
    change.inFridge
      ? [...current.filter((n) => ingredientKey(n) !== ingredientKey(change.name)), change.name]
      : current.filter((n) => ingredientKey(n) !== ingredientKey(change.name)),
  );
  const [addState, addCustom] = useActionState<FormState, FormData>(addFridgeItemAction, null);
  const [suggestState, suggest, suggesting] = useActionState<FridgeSuggestState, FormData>(suggestFromFridgeAction, null);

  const keys = new Set(items.map(ingredientKey));
  const chipNames = new Set(FRIDGE_CHIPS.flatMap((g) => g.items.map(ingredientKey)));
  const custom = items.filter((n) => !chipNames.has(ingredientKey(n)));
  const cookable = cookWithWhatIHave(items, 6);

  const toggle = (name: string) => {
    const inFridge = !keys.has(ingredientKey(name));
    startTransition(async () => {
      applyChange({ name, inFridge });
      await setFridgeItemAction(name, inFridge);
    });
  };

  const withKey = (form: FormData) => {
    const key = provider === "demo" ? null : readBrowserKey(provider);
    if (key) form.set("browserKey", key);
    return form;
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        {FRIDGE_CHIPS.map((group) => (
          <div key={group.category}>
            <p className="mb-1.5 text-xs font-medium tracking-wide text-stone-400 uppercase">
              <span aria-hidden>{group.icon}</span> {group.category}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {group.items.map((name) => {
                const selected = keys.has(ingredientKey(name));
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggle(name)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      selected
                        ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                        : "border-stone-200 bg-white text-stone-600 hover:border-emerald-300 hover:bg-emerald-50"
                    }`}
                  >
                    {selected ? "✓ " : "+ "}
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <div>
          <p className="mb-1.5 text-xs font-medium tracking-wide text-stone-400 uppercase">
            <span aria-hidden>✍️</span> Anything else
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {custom.map((name) => (
              <span key={name} className="inline-flex items-center gap-1 rounded-full border border-emerald-600 bg-emerald-600 py-1 pr-1 pl-3 text-xs font-medium text-white">
                {name}
                <button
                  type="button"
                  onClick={() => toggle(name)}
                  className="rounded-full px-1.5 leading-none hover:bg-emerald-700"
                  aria-label={`Remove ${name}`}
                >
                  ×
                </button>
              </span>
            ))}
            <form action={addCustom} key={addState?.ok ? addState.message : "add"} className="flex items-center gap-1.5">
              <label className="sr-only" htmlFor="fridge-custom">Add an ingredient</label>
              <input id="fridge-custom" name="name" maxLength={40} placeholder="e.g. Mushrooms" className="field !w-40 !rounded-full !py-1 text-xs" />
              <SubmitButton pendingLabel="…" className="rounded-full bg-stone-900 px-3 py-1 text-xs font-medium text-white hover:bg-stone-700">
                Add
              </SubmitButton>
            </form>
          </div>
          {addState && !addState.ok && <p className="mt-1 text-xs text-red-600">{addState.message}</p>}
        </div>
        <p className="text-xs text-stone-400">
          {items.length === 0 ? "Your fridge list is empty." : `${items.length} ${items.length === 1 ? "item" : "items"} saved.`} Your list is saved automatically.
        </p>
      </div>

      <div className="border-t border-stone-100 pt-5">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-stone-800">🍳 Cook with what I have</h3>
          <p className="text-xs text-stone-500">Recipes you can make now, with at most 2 ingredients missing.</p>
        </div>
        {items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stone-200 p-4 text-center text-sm text-stone-400">Tap a few ingredients above to see what you can cook.</p>
          ) : cookable.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stone-200 p-4 text-center text-sm text-stone-400">
              Nothing in the recipe book fits yet. Add a couple more ingredients, or ask for tailored recipes below.
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-3">
              {cookable.map(({ recipe }) => (
                <RecipeCard key={recipe.id} recipe={recipe} fridge={items} today={today} highlight />
              ))}
            </ul>
          )}
      </div>

      <div className="rounded-2xl border border-violet-200 bg-violet-50/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-stone-800">✨ Tailored recipes from your fridge</h3>
            <p className="text-xs text-stone-500">Uses the AI chosen in the concierge (or the built-in recipe book) to cook with exactly what you have.</p>
          </div>
          <form action={(form) => suggest(withKey(form))}>
            <SubmitButton pendingLabel="Cooking up ideas…" className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700">
              Suggest Recipes from My Fridge
            </SubmitButton>
          </form>
        </div>
        {!suggesting && suggestState && (
          <div className="mt-4 space-y-2">
            {!suggestState.ok ? (
              <p className="text-sm text-stone-600">{suggestState.message}</p>
            ) : (
              <>
                {suggestState.notice && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{suggestState.notice}</p>}
                <ul className="grid gap-3 md:grid-cols-3">
                  {suggestState.recipes.map((recipe) => (
                    <RecipeCard key={recipe.id} recipe={recipe} fridge={items} today={today} />
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** "Get More Recommendations": new ideas from the AI, or the next ones from the recipe book. */
export function MoreIdeasButton({ provider }: { provider: string }) {
  const [state, more] = useActionState<FormState, FormData>(moreMealsAction, null);
  return (
    <div className="flex items-center gap-3">
      {state && <span role="status" className="hidden text-xs text-stone-500 md:inline">{state.message}</span>}
      <form
        action={(form) => {
          const key = provider === "demo" ? null : readBrowserKey(provider);
          if (key) form.set("browserKey", key);
          more(form);
        }}
      >
        <SubmitButton pendingLabel="Finding ideas…" className="rounded-full bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-stone-700">
          ✨ Get More Recommendations
        </SubmitButton>
      </form>
    </div>
  );
}
