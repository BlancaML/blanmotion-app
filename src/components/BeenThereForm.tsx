"use client";

// On a ✨ Wishlist card: "Been there?" starts on "Not been yet" (nothing to do).
// Once you pick your stars, the "❤️ Move to Favourites" button appears and saves that rating.

import { useState } from "react";
import { setPlaceStatusAction } from "@/app/(app)/places/actions";
import { stars } from "@/lib/places";
import { SubmitButton } from "./SubmitButton";

export function BeenThereForm({ id, name }: { id: number; name: string }) {
  const [rating, setRating] = useState("");
  return (
    <form action={setPlaceStatusAction} className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-stone-50 p-1.5">
      <input type="hidden" name="id" value={id} />
      <label className="flex items-center gap-1.5 text-[11px] text-stone-500">
        Been there?
        <select
          name="rating"
          value={rating}
          onChange={(e) => setRating(e.target.value)}
          aria-label={`Your rating for ${name}`}
          className="field !w-auto !py-0.5 text-[11px]"
        >
          <option value="">Not been yet</option>
          {[5, 4, 3, 2, 1].map((r) => (
            <option key={r} value={r}>
              {stars(r)}
            </option>
          ))}
        </select>
      </label>
      {rating && (
        <SubmitButton name="status" value="favorite" pendingLabel="Moving…" className="rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700">
          ❤️ Move to Favourites
        </SubmitButton>
      )}
    </form>
  );
}
