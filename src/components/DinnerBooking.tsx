"use client";

// Booking status for restaurant plans (lunch or dinner):
//  • DinnerBookingControls: the ⏳/✅ pill (click to switch), "Open in Maps ↗" and a quick Mark as booked / Mark pending button.
//  • BookingReturnPrompt: after you open Maps for a pending dinner and come back to this tab,
//    asks "Did you finish booking Dinner at …?" with Yes / Not yet.

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { setBookingStatusAction } from "@/app/(app)/actions";
import type { BookingStatus } from "@/lib/booking-status";

/** sessionStorage key: the pending dinner whose Maps link you just opened. */
export const BOOKING_RETURN_KEY = "hub:booking-return";

type Remembered = { id: number; title: string; at: number };

function readRemembered(): Remembered | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(BOOKING_RETURN_KEY) ?? "null");
    return value && typeof value.id === "number" && typeof value.title === "string" ? value : null;
  } catch {
    return null;
  }
}

function save(id: number, status: BookingStatus) {
  const form = new FormData();
  form.set("id", String(id));
  form.set("status", status);
  return setBookingStatusAction(form);
}

const PILL: Record<BookingStatus, { label: string; className: string; next: string }> = {
  pending: {
    label: "⏳ Pending booking",
    className: "bg-amber-50 text-amber-800 ring-amber-300 hover:bg-amber-100",
    next: "Click once you've booked a table",
  },
  booked: {
    label: "✅ Booked",
    className: "bg-emerald-50 text-emerald-800 ring-emerald-300 hover:bg-emerald-100",
    next: "Click to mark it as not booked yet",
  },
};

export function BookingPill({ status, onClick, disabled }: { status: BookingStatus; onClick?: () => void; disabled?: boolean }) {
  const pill = PILL[status];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={pill.next}
      aria-label={`${pill.label}. ${pill.next}.`}
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 transition disabled:opacity-60 ${pill.className}`}
    >
      {pill.label}
    </button>
  );
}

export function DinnerBookingControls({
  itemId,
  title,
  status,
  mapsUrl,
}: {
  itemId: number;
  title: string;
  status: BookingStatus;
  mapsUrl: string | null;
}) {
  const [optimistic, setOptimistic] = useOptimistic(status);
  const [isPending, startTransition] = useTransition();
  const next: BookingStatus = optimistic === "pending" ? "booked" : "pending";

  const toggle = () =>
    startTransition(async () => {
      setOptimistic(next);
      await save(itemId, next);
      if (next === "booked") sessionStorage.removeItem(BOOKING_RETURN_KEY);
    });

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
      <BookingPill status={optimistic} onClick={toggle} disabled={isPending} />
      {mapsUrl && (
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-emerald-700 hover:underline"
          onClick={() => {
            // Remember it, so we can ask "Did you finish booking?" when you come back.
            if (optimistic === "pending") {
              sessionStorage.setItem(BOOKING_RETURN_KEY, JSON.stringify({ id: itemId, title, at: Date.now() } satisfies Remembered));
            }
          }}
        >
          Open in Maps ↗
        </a>
      )}
      <button
        type="button"
        onClick={toggle}
        disabled={isPending}
        className="rounded-md px-1.5 py-0.5 font-medium text-stone-500 ring-1 ring-stone-200 hover:bg-stone-50 hover:text-stone-800 disabled:opacity-60"
      >
        {optimistic === "pending" ? "Mark as booked" : "Mark pending"}
      </button>
    </div>
  );
}

/** Shown at the top of "Restaurant reservations". `pendingIds`: dinners that are still pending (from the server). */
export function BookingReturnPrompt({ pendingIds }: { pendingIds: number[] }) {
  const [asking, setAsking] = useState<Remembered | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const pendingKey = pendingIds.join(",");

  useEffect(() => {
    const pending = new Set(pendingKey ? pendingKey.split(",").map(Number) : []);
    let leftTab = false;
    const check = () => {
      const remembered = readRemembered();
      if (!remembered || !pending.has(remembered.id)) {
        if (remembered) sessionStorage.removeItem(BOOKING_RETURN_KEY); // booked or deleted meanwhile
        setAsking(null);
        return;
      }
      // Only ask once you've actually been away (or after a reload, e.g. on a phone).
      if (leftTab || Date.now() - remembered.at > 3000) setAsking(remembered);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leftTab = true;
      else check();
    };
    const onBlur = () => {
      leftTab = true;
    };
    check();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", check);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", check);
      window.removeEventListener("blur", onBlur);
    };
  }, [pendingKey]);

  if (done) {
    return (
      <p role="status" className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-200">
        {done}
      </p>
    );
  }
  if (!asking) return null;

  const answer = (booked: boolean) => {
    sessionStorage.removeItem(BOOKING_RETURN_KEY);
    if (!booked) {
      setAsking(null);
      return;
    }
    startTransition(async () => {
      const result = await save(asking.id, "booked");
      setAsking(null);
      setDone(result.message);
      setTimeout(() => setDone(null), 4000);
    });
  };

  return (
    <div role="alertdialog" aria-live="polite" aria-label="Booking check" className="mb-3 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
      <p className="text-sm font-medium text-amber-900">Did you finish booking {asking.title}?</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => answer(true)}
          disabled={isPending}
          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {isPending ? "Saving…" : "Yes, mark as booked"}
        </button>
        <button
          type="button"
          onClick={() => answer(false)}
          disabled={isPending}
          className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50"
        >
          Not yet
        </button>
      </div>
    </div>
  );
}
