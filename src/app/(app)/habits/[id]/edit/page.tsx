// Edit a habit ("/habits/3/edit"): change it, archive it, or delete it for good.

import Link from "next/link";
import { notFound } from "next/navigation";
import { HabitForm } from "@/components/AddHabitForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { archiveHabitAction, deleteHabitAction } from "../../../actions";

export const metadata = { title: "Edit habit · Daily & Life Hub" };

export default async function EditHabitPage({ params }: PageProps<"/habits/[id]/edit">) {
  const { id } = await params;
  const { user, store } = await getAppContext();
  const habit = Number.isInteger(Number(id)) ? await store.getHabit(user.id, Number(id)) : null;
  if (!habit) notFound();

  return (
    <>
      <PageHeader title={`Edit ${habit.icon} ${habit.name}`}>
        <Link href="/habits" className="text-sm text-stone-500 hover:text-stone-800">← Back to habits</Link>
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Details" icon="✏️" className="lg:col-span-2">
          <HabitForm habit={habit} />
        </Card>
        <Card title="Remove" icon="🗑️">
          <div className="space-y-4 text-sm text-stone-600">
            <form action={archiveHabitAction} className="space-y-2">
              <input type="hidden" name="habitId" value={habit.id} />
              <input type="hidden" name="returnTo" value="/habits" />
              <p><strong>Archive</strong> hides the habit but keeps its history and the points it earned.</p>
              <SubmitButton className="w-full rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium hover:bg-stone-50">
                Archive habit
              </SubmitButton>
            </form>
            <form action={deleteHabitAction} className="space-y-2">
              <input type="hidden" name="habitId" value={habit.id} />
              <p><strong>Delete</strong> removes the habit, all its check-offs and the points they earned. This can&apos;t be undone.</p>
              <SubmitButton
                confirm={`Delete “${habit.name}” and its history for good? This can't be undone.`}
                className="w-full rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
              >
                Delete habit
              </SubmitButton>
            </form>
          </div>
        </Card>
      </div>
    </>
  );
}
