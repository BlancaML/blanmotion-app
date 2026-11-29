// Edit a planner item ("/planner/12/edit").

import Link from "next/link";
import { notFound } from "next/navigation";
import { PlannerItemForm } from "@/components/AddPlannerItemForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { PLANNER_ITEM_POINTS } from "@/lib/points";
import { deletePlannerItemAction } from "../../../actions";

export const metadata = { title: "Edit item · Daily & Life Hub" };

export default async function EditPlannerItemPage({ params }: PageProps<"/planner/[id]/edit">) {
  const { id } = await params;
  const { user, store } = await getAppContext();
  const item = Number.isInteger(Number(id)) ? await store.getPlannerItem(user.id, Number(id)) : null;
  if (!item) notFound();
  const back = `/planner?date=${item.date}`;

  return (
    <>
      <PageHeader title={`Edit “${item.title}”`}>
        <Link href={back} className="text-sm text-stone-500 hover:text-stone-800">← Back to planner</Link>
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Details" icon="✏️" className="lg:col-span-2">
          <PlannerItemForm item={item} defaultDate={item.date} />
        </Card>
        <Card title="Delete" icon="🗑️">
          <form action={deletePlannerItemAction} className="space-y-2 text-sm text-stone-600">
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="returnTo" value={back} />
            <p>
              Removes this item from your planner{item.done ? ` and takes back its ${PLANNER_ITEM_POINTS} points` : ""}. This can&apos;t be undone.
            </p>
            <SubmitButton
              confirm={`Delete “${item.title}”? This can't be undone.`}
              className="w-full rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
            >
              Delete item
            </SubmitButton>
          </form>
        </Card>
      </div>
    </>
  );
}
