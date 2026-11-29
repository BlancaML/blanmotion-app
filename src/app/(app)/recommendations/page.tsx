// Ideas ("/recommendations", the old address keeps working): meals with full recipes, "What's in my fridge",
// books (📚 Add to Readings) and places, trips & outdoors (✨ Save to Wishlist, 📅 Add to Planner).

import { FridgePanel, MoreIdeasButton } from "@/components/FridgePanel";
import { IdeaActions } from "@/components/IdeaActions";
import { MobileSection, MobileSections } from "@/components/MobileSections";
import { RecipeCard } from "@/components/Recipes";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { getCategory } from "@/lib/categories";
import { formatShort, startOfWeek, type ISODate } from "@/lib/dates";
import { datePresets, ideaLocation, plannerChoicesFor } from "@/lib/ideas";
import type { Recommendation, RecommendationKind } from "@/lib/data/types";
import { recipeFor } from "@/lib/services/meals";
import { KIND_INFO, getWeeklyPicks } from "@/lib/services/recommendations";
import { shuffleAction, toggleFavoriteAction } from "../actions";

export const metadata = { title: "Ideas · Daily & Life Hub" };

/** ✨ Save to Wishlist / 📅 Add to Planner / 📚 Add to Readings for one idea. */
function ActionsFor({ rec, today }: { rec: Recommendation; today: ISODate }) {
  if (rec.kind === "meal") return null;
  return (
    <IdeaActions
      id={rec.id}
      kind={rec.kind}
      location={ideaLocation(rec.title)}
      categories={plannerChoicesFor(rec).map((id) => {
        const c = getCategory(id);
        return { id, label: c.label, icon: c.icon };
      })}
      today={today}
      presets={datePresets(today)}
    />
  );
}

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

function RecCard({ rec, today }: { rec: Recommendation; today: ISODate }) {
  return (
    <li className="flex flex-col rounded-xl border border-stone-200 bg-stone-50/50 p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-stone-800">{rec.title}</h3>
        <FavoriteButton rec={rec} />
      </div>
      <p className="mt-1 flex-1 text-sm text-stone-500">{rec.description}</p>
      {rec.tag && (
        <div className="mt-3">
          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-stone-500 ring-1 ring-stone-200">{rec.tag}</span>
        </div>
      )}
      <ActionsFor rec={rec} today={today} />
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
      <PageHeader title="Ideas" subtitle={`This week's picks · week of ${formatShort(startOfWeek(today))}`} />

      <MobileSections
        tabs={[
          { id: "meals", label: "Meal Ideas" },
          { id: "fridge", label: "My Fridge" },
          { id: "more", label: "Books & Places" },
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
                  <RecCard key={rec.id} rec={rec} today={today} />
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
                  <RecCard key={rec.id} rec={rec} today={today} />
                ))}
              </ul>
            )}
          </Card>
        ))}

        <Card title="Saved ideas" icon="♥">
          {picks.favorites.length === 0 ? (
            <EmptyState>Tap ♡ on any idea to save it here.</EmptyState>
          ) : (
            <ul className="grid gap-3 md:grid-cols-3">
              {picks.favorites.map((rec) => (
                <li key={rec.id} className="rounded-xl border border-rose-100 bg-rose-50/40 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-stone-400">{KIND_INFO[rec.kind].icon} {KIND_INFO[rec.kind].label}</p>
                      <p className="text-sm font-medium text-stone-800">{rec.title}</p>
                    </div>
                    <FavoriteButton rec={rec} />
                  </div>
                  <ActionsFor rec={rec} today={today} />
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
