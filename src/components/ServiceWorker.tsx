"use client";

// Registers public/sw.js (the offline page for the installed phone app).
// Only on the real site: during `npm run dev` it's skipped, so it never gets in the way of live reloading.

import { useEffect } from "react";

export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Not supported or blocked (e.g. private browsing): the app works exactly the same without it.
    });
  }, []);
  return null;
}
