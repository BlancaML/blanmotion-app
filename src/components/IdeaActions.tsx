"use client";

// The buttons under each idea on /recommendations ("Ideas"):
//  • places, trips & outdoors: ✨ Save to Wishlist (straight to /places) and 📅 Add to Planner (start + optional end date, category)
//  • books: 📚 Add to Readings (start date + optional finish date)

import { useActionState, useState } from "react";
import { addIdeaToPlannerAction, saveIdeaToWishlistAction } from "@/app/(app)/recommendations/actions";
import type { FormState } from "@/app/(app)/action-helpers";
import { SubmitButton } from "./SubmitButton";

export type IdeaChoice = { id: string; label: string; icon: string };

const button = "rounded-lg px-2 py-1 text-xs font-semibold ring-1 transition";

export function IdeaActions({
  id,
  kind,
  location,
  categories,
  today,
  presets,
}: {
  id: number;
  kind: "book" | "place";
  /** Where the idea is (null = you type the city and country when saving). */
  location: { city: string; country: string } | null;
  /** Planner categories to offer, the default first. */
  categories: IdeaChoice[];
  today: string;
  presets: { label: string; date: string }[];
}) {
  const [open, setOpen] = useState<"plan" | "wish" | null>(null);
  const [planState, plan] = useActionState<FormState, FormData>(addIdeaToPlannerAction, null);
  const [wishState, wish] = useActionState<FormState, FormData>(saveIdeaToWishlistAction, null);
  const [start, setStart] = useState(today);
  // Which answer was showing when a panel was opened: once a newer answer is a success, the panel closes itself.
  const [openedWith, setOpenedWith] = useState<{ plan: FormState; wish: FormState }>({ plan: null, wish: null });
  const planOpen = open === "plan" && !(planState?.ok && planState !== openedWith.plan);
  const wishOpen = open === "wish" && !(wishState?.ok && wishState !== openedWith.wish);
  const toggle = (which: "plan" | "wish") => {
    const isOpen = which === "plan" ? planOpen : wishOpen;
    setOpenedWith({ plan: planState, wish: wishState });
    setOpen(isOpen ? null : which);
  };

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {kind === "place" &&
          (location ? (
            <form action={wish}>
              <input type="hidden" name="id" value={id} />
              <SubmitButton pendingLabel="Saving…" className={`${button} bg-terracotta-50 text-terracotta-700 ring-terracotta-200 hover:bg-terracotta-100`}>
                ✨ Save to Wishlist
              </SubmitButton>
            </form>
          ) : (
            <button type="button" aria-expanded={wishOpen} onClick={() => toggle("wish")} className={`${button} bg-terracotta-50 text-terracotta-700 ring-terracotta-200 hover:bg-terracotta-100`}>
              ✨ Save to Wishlist
            </button>
          ))}
        <button
          type="button"
          aria-expanded={planOpen}
          onClick={() => toggle("plan")}
          className={`${button} bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100`}
        >
          {kind === "book" ? "📚 Add to Readings" : "📅 Add to Planner"}
        </button>
      </div>

      {wishOpen && !location && (
        <form action={wish} className="space-y-2 rounded-lg bg-white p-2.5 ring-1 ring-stone-200">
          <input type="hidden" name="id" value={id} />
          <p className="text-[11px] text-stone-500">Where is it? (used for the map and filters)</p>
          <div className="grid grid-cols-2 gap-2">
            <input name="city" required placeholder="City or area" aria-label="City" className="field !py-1 text-xs" />
            <input name="country" required placeholder="Country" aria-label="Country" className="field !py-1 text-xs" />
          </div>
          <SubmitButton pendingLabel="Saving…" className="rounded-lg bg-terracotta-600 px-3 py-1 text-xs font-semibold text-white hover:bg-terracotta-700">
            Save to Wishlist
          </SubmitButton>
        </form>
      )}

      {planOpen && (
        <form action={plan} className="space-y-2 rounded-lg bg-white p-2.5 ring-1 ring-stone-200">
          <input type="hidden" name="id" value={id} />
          {/* Stacked: the idea cards can be narrow (3 per row), and date boxes need the room. */}
          <div className="grid gap-2">
            <label className="text-[11px] text-stone-500">
              {kind === "book" ? "Start reading" : "Start date"}
              <input type="date" name="start" required min={today} value={start} onChange={(e) => setStart(e.target.value)} className="field mt-0.5 !py-1 text-xs" />
            </label>
            <label className="text-[11px] text-stone-500">
              {kind === "book" ? "Finish by (optional)" : "End date (optional)"}
              <input type="date" name="end" min={start || today} className="field mt-0.5 !py-1 text-xs" />
            </label>
          </div>
          <div className="flex flex-wrap gap-1">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setStart(p.date)}
                className={`rounded-full px-2 py-0.5 text-[11px] ring-1 ${start === p.date ? "bg-stone-900 text-white ring-stone-900" : "text-stone-600 ring-stone-200 hover:bg-stone-50"}`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {kind === "book" ? (
            <input type="hidden" name="category" value="readings" />
          ) : (
            <label className="block text-[11px] text-stone-500">
              Category
              <select name="category" defaultValue={categories[0]?.id} className="field mt-0.5 !py-1 text-xs">
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <SubmitButton pendingLabel="Adding…" className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
            {kind === "book" ? "Add to Readings" : "Add to Planner"}
          </SubmitButton>
        </form>
      )}

      {[wishState, planState].map(
        (state, i) =>
          state && (
            <p key={i} role="status" className={`text-xs ${state.ok ? "text-emerald-700" : "text-red-600"}`}>
              {state.message}
            </p>
          ),
      )}
    </div>
  );
}
