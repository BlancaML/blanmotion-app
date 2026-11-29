// Edit a saved place ("/places/4/edit").

import Link from "next/link";
import { notFound } from "next/navigation";
import { PlaceForm } from "@/components/PlaceForm";
import { SubmitButton } from "@/components/SubmitButton";
import { Card, PageHeader } from "@/components/ui";
import { getAppContext } from "@/lib/app-context";
import { deletePlaceAction } from "../../actions";

export const metadata = { title: "Edit place · Daily & Life Hub" };

export default async function EditPlacePage({ params }: PageProps<"/places/[id]/edit">) {
  const { id } = await params;
  const { user, store } = await getAppContext();
  const place = Number.isInteger(Number(id)) ? await store.getPlace(user.id, Number(id)) : null;
  if (!place) notFound();
  const locations = await store.listPlaceLocations(user.id);

  return (
    <>
      <PageHeader title={`Edit “${place.name}”`}>
        <Link href="/places" className="text-sm text-stone-500 hover:text-stone-800">← Back to places</Link>
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Details" icon="✏️" className="lg:col-span-2">
          <PlaceForm place={place} locations={locations} />
        </Card>
        <Card title="Delete" icon="🗑️">
          <form action={deletePlaceAction} className="space-y-2 text-sm text-stone-600">
            <input type="hidden" name="id" value={place.id} />
            <input type="hidden" name="returnTo" value="places" />
            <p>Removes this place from your list. Planner items you already made for it stay.</p>
            <SubmitButton
              confirm={`Delete “${place.name}”?`}
              className="w-full rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
            >
              Delete place
            </SubmitButton>
          </form>
        </Card>
      </div>
    </>
  );
}
