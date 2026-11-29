// One calendar item: check box, time, title, category, location and notes.

import Link from "next/link";
import { deletePlannerItemAction, togglePlannerItemAction } from "@/app/(app)/actions";
import type { PlannerItem } from "@/lib/data/types";
import { mapsUrlFromNotes, restaurantFromItem } from "@/lib/booking-status";
import { isGoogleMapsUrl, mapsLinkFor } from "@/lib/places";
import { PLANNER_ITEM_POINTS } from "@/lib/points";
import { DinnerBookingControls } from "./DinnerBooking";
import { CategoryBadge } from "./ui";
import { SubmitButton } from "./SubmitButton";

/** Show Google Maps links in notes as a short "Open in Maps ↗" link (or hide them); everything else stays plain text. */
function renderNotes(notes: string, { hideMaps = false } = {}) {
  return notes.split(/(https:\/\/\S+)/).map((part, i) =>
    isGoogleMapsUrl(part) ? (
      hideMaps ? null : (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="font-medium text-emerald-700 hover:underline">
        Open in Maps ↗
      </a>
      )
    ) : (
      part.replace(/Map:\s*$/, "")
    ),
  );
}

/** For dinner plans: the Maps link from the note, or a Maps search for the restaurant. */
function dinnerMapsUrl(item: PlannerItem) {
  const fromNotes = mapsUrlFromNotes(item.notes);
  if (fromNotes) return fromNotes;
  const restaurant = restaurantFromItem(item);
  return restaurant ? mapsLinkFor({ name: restaurant.name, city: restaurant.city ?? "", mapsUrl: null }) : null;
}

export function PlannerItemRow({ item, showDelete = false }: { item: PlannerItem; showDelete?: boolean }) {
  const time = item.startTime ? `${item.startTime}${item.endTime ? `–${item.endTime}` : ""}` : "Any time";
  return (
    <li className="group flex items-start gap-3 py-2.5">
      <form action={togglePlannerItemAction} className="pt-0.5">
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="done" value={String(!item.done)} />
        <SubmitButton
          title={item.done ? "Mark as not done" : `Mark as done (+${PLANNER_ITEM_POINTS} pts)`}
          className={`flex h-5 w-5 items-center justify-center rounded-md border-2 text-[11px] font-bold ${
            item.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-stone-300 bg-white text-transparent hover:border-emerald-400"
          }`}
        >
          ✓
        </SubmitButton>
      </form>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`text-sm font-medium ${item.done ? "text-stone-400 line-through" : "text-stone-800"}`}>{item.title}</span>
          <CategoryBadge category={item.category} />
          {item.external && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] text-stone-500 ring-1 ring-stone-200"
              title={`Synced from ${item.external.label}. Changes there show up at the next sync.`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.external.color }} aria-hidden />
              {item.external.label}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-stone-500">
          <span className="tabular-nums">{time}</span>
          {item.location && <> · 📍 {item.location}</>}
        </p>
        {item.notes && <p className="mt-0.5 text-xs text-stone-400">{renderNotes(item.notes, { hideMaps: Boolean(item.bookingStatus) })}</p>}
        {item.bookingStatus && (
          <DinnerBookingControls itemId={item.id} title={item.title} status={item.bookingStatus} mapsUrl={dinnerMapsUrl(item)} />
        )}
      </div>
      {showDelete && (
        // Always visible on phones (no hover there); revealed on hover on bigger screens.
        <div className="flex shrink-0 items-center sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
          <Link
            href={`/planner/${item.id}/edit`}
            className="rounded-md px-2 py-1 text-xs text-stone-500 hover:bg-stone-100 hover:text-stone-800"
          >
            Edit
          </Link>
          <form action={deletePlannerItemAction}>
            <input type="hidden" name="id" value={item.id} />
            <SubmitButton
              title="Delete"
              confirm={`Delete “${item.title}”? This can't be undone.`}
              className="rounded-md px-2 py-1 text-xs text-stone-400 hover:bg-red-50 hover:text-red-600"
            >
              Delete
            </SubmitButton>
          </form>
        </div>
      )}
    </li>
  );
}
