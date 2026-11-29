"use client";

// Read a value from this browser's localStorage and re-render when it changes
// (in this tab or another one). Used for browser-saved API keys.

import { useSyncExternalStore } from "react";

export const STORAGE_EVENT = "dlh-storage";

export function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(STORAGE_EVENT, callback);
  };
}

export function useStoredValue(key: string) {
  return useSyncExternalStore(
    subscribeStorage,
    () => window.localStorage.getItem(key),
    () => null,
  );
}

/** Tell every hook in this tab that storage changed. */
export const announceStorageChange = () => window.dispatchEvent(new Event(STORAGE_EVENT));
