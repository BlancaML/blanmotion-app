"use client";

// "+ Add Restaurants": opens the add-event form (a <details> on the page), scrolls to it and puts the cursor in "What".

import type { ReactNode } from "react";

export function QuickAddButton({ targetId, children }: { targetId: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => {
        const details = document.getElementById(targetId);
        if (!(details instanceof HTMLDetailsElement)) return;
        details.open = true;
        details.scrollIntoView({ behavior: "smooth", block: "center" });
        details.querySelector<HTMLInputElement>("input[name='title']")?.focus({ preventScroll: true });
      }}
      className="shrink-0 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
    >
      {children}
    </button>
  );
}
