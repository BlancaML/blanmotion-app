"use client";

// Segmented tabs for long pages on phones: only the chosen section is shown, so there's
// no endless scrolling. On big screens (lg and up) the tabs disappear and every section
// shows in the normal multi-column layout.
//
// Usage (sections can be server components):
//   <MobileSections tabs={[{ id: "today", label: "Today's Habits" }, …]}>
//     <MobileSection id="today">…</MobileSection>
//   </MobileSections>

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const ActiveTab = createContext<string | null>(null);

export type MobileTab = { id: string; label: string };

export function MobileSections({ tabs, children }: { tabs: MobileTab[]; children: ReactNode }) {
  const [active, setActive] = useState(tabs[0]?.id ?? "");

  // Open a tab straight from a link such as /habits#new.
  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.slice(1);
      if (tabs.some((t) => t.id === id)) setActive(id);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [tabs]);

  return (
    <ActiveTab.Provider value={active}>
      <div className="sticky top-14 z-10 -mx-4 mb-4 bg-[#f7f5f2]/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">
        <div role="tablist" aria-label="Sections" className="flex gap-1 rounded-xl bg-stone-200/70 p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={active === tab.id}
              aria-controls={`section-${tab.id}`}
              onClick={() => setActive(tab.id)}
              className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold whitespace-nowrap transition ${
                active === tab.id ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
      {children}
    </ActiveTab.Provider>
  );
}

/**
 * One section. On phones it's hidden unless its tab is chosen.
 * `mobileOnly` sections never show on big screens (e.g. a "today only" list the desktop doesn't need).
 */
export function MobileSection({
  id,
  children,
  className = "",
  mobileOnly = false,
}: {
  id: string;
  children: ReactNode;
  className?: string;
  mobileOnly?: boolean;
}) {
  const active = useContext(ActiveTab);
  const hiddenOnPhone = active !== null && active !== id;
  return (
    <div
      id={`section-${id}`}
      role="tabpanel"
      aria-labelledby={`tab-${id}`}
      className={`${hiddenOnPhone ? "max-lg:hidden" : ""} ${mobileOnly ? "lg:hidden" : ""} ${className}`}
    >
      {children}
    </div>
  );
}
