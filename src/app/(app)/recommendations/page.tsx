// Weekly Ideas ("/recommendations"): meals with full recipes, "What's in my fridge", books and places.

import { FridgePanel, MoreIdeasButton } from "@/components/FridgePanel";
import { MobileSection, MobileSections } from "@/components/MobileSections";
import { RecipeCard } from "@/components/Recipes";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { formatShort, startOfWeek } from "@/lib/dates";
import type { Recommendation, RecommendationKind } from "@/lib/data/types";
import { recipeFor } from "@/lib/services/meals";
import { KIND_INFO, getWeeklyPicks } from "@/lib/services/recommendations";
import { planVisitAction, shuffleAction, toggleFavoriteAction } from "../actions";

export const metadata = { title: "Weekly ideas · Daily & Life Hub" };

function FavoriteButton({ rec }: { rec: Recommendation }) {
  return (
    <form action={toggleFavoriteAction}>
      <input type="hidden" name="id" value={rec.id} />
      <SubmitButton
        title={rec.favorite ? "Remove from saved" : "Save for later"}
        className={`rounded-full px-2 py-1 text-base leading-none ${rec.favorite ? "text-rose-500" : "text-stone-300 hover:text-rose-400"}`}
      >
        {rec.favorite ? "♥" : "♡"}
        <span className="sr-only">{rec.favorite ? "Saved" : "Save"}</span>
      </SubmitButton>
    </form>
  );
}

function RecCard({ rec }: { rec: Recommendation }) {
  return (
    <li className="flex flex-col rounded-xl border border-stone-200 bg-stone-50/50 p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-stone-800">{rec.title}</h3>
        <FavoriteButton rec={rec} />
      </div>
      <p className="mt-1 flex-1 text-sm text-stone-500">{rec.description}</p>
      <div className="mt-3 flex items-center justify-between gap-2">
        {rec.tag && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-stone-500 ring-1 ring-stone-200">{rec.tag}</span>}
        {rec.kind === "place" && (
          <form action={planVisitAction}>
            <input type="hidden" name="id" value={rec.id} />
            <SubmitButton pendingLabel="Adding…" className="rounded-lg px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50">
              + Plan for Saturday
            </SubmitButton>
          </form>
        )}
      </div>
    </li>
  );
}

export default async function RecommendationsPage() {
  const { user, store, today } = await getAppContext();
  const [picks, fridge, settings] = await Promise.all([
    getWeeklyPicks(store, user.id),
    store.listFridgeItems(user.id),
    store.getSettings(user.id),
  ]);
  const kinds: RecommendationKind[] = ["book", "place"];

  return (
    <>
      <PageHeader title="Weekly ideas" subtitle={`This week's picks · week of ${formatShort(startOfWeek(today))}`} />

      <MobileSections
        tabs={[
          { id: "meals", label: "Meal Ideas" },
          { id: "fridge", label: "My Fridge" },
          { id: "more", label: "Books & Trips" },
        ]}
      >
      <div className="space-y-6">
        <MobileSection id="meals">
        <Card title="Meals for the week" icon="🍽️" action={<MoreIdeasButton provider={settings.llmProvider} />}>
          {picks.meal.length === 0 ? (
            <EmptyState>No meal ideas yet. Press “Get More Recommendations”.</EmptyState>
          ) : (
            <ul className="grid gap-3 md:grid-cols-3">
              {picks.meal.map((rec) => {
                const recipe = recipeFor(rec);
                return recipe ? (
                  <RecipeCard key={rec.id} recipe={recipe} fridge={fridge} today={today} corner={<FavoriteButton rec={rec} />} />
                ) : (
                  <RecCard key={rec.id} rec={rec} />
                );
              })}
            </ul>
          )}
        </Card>

        </MobileSection>

        <MobileSection id="fridge">
        <Card title="What's in my fridge" icon="🧊">
          <FridgePanel fridge={fridge} today={today} provider={settings.llmProvider} />
        </Card>
        </MobileSection>

        <MobileSection id="more" className="space-y-6">

        {kinds.map((kind) => (
          <Card
            key={kind}
            title={KIND_INFO[kind].label}
            icon={KIND_INFO[kind].icon}
            action={
              <form action={shuffleAction}>
                <input type="hidden" name="kind" value={kind} />
                <SubmitButton pendingLabel="Shuffling…" className="rounded-full border border-stone-200 px-3 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50">
                  ↻ New suggestions
                </SubmitButton>
              </form>
            }
          >
            {picks[kind].length === 0 ? (
              <EmptyState>No ideas yet.</EmptyState>
            ) : (
              <ul className="grid gap-3 md:grid-cols-3">
                {picks[kind].map((rec) => (
                  <RecCard key={rec.id} rec={rec} />
                ))}
              </ul>
            )}
          </Card>
        ))}

        <Card title="Saved for later" icon="♥">
          {picks.favorites.length === 0 ? (
            <EmptyState>Tap ♡ on any idea to save it here.</EmptyState>
          ) : (
            <ul className="grid gap-3 md:grid-cols-3">
              {picks.favorites.map((rec) => (
                <li key={rec.id} className="flex items-start justify-between gap-2 rounded-xl border border-rose-100 bg-rose-50/40 p-3">
                  <div>
                    <p className="text-xs text-stone-400">{KIND_INFO[rec.kind].icon} {KIND_INFO[rec.kind].label}</p>
                    <p className="text-sm font-medium text-stone-800">{rec.title}</p>
                  </div>
                  <FavoriteButton rec={rec} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        </MobileSection>
      </div>
      </MobileSections>
    </>
  );
}
