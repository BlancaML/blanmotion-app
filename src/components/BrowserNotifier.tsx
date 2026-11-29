"use client";

// Shows ONE browser notification per day (if you turned it on and allowed it),
// summarising today's and tomorrow's reminders. Renders nothing on the page.

import { useEffect } from "react";

export function BrowserNotifier({ today, lines }: { today: string; lines: string[] }) {
  useEffect(() => {
    if (lines.length === 0 || !("Notification" in window) || Notification.permission !== "granted") return;
    const key = "dlh.lastNotified";
    if (window.localStorage.getItem(key) === today) return;
    window.localStorage.setItem(key, today);
    new Notification(`Daily & Life Hub: ${lines.length} reminder${lines.length === 1 ? "" : "s"}`, {
      body: lines.slice(0, 4).join("\n"),
      tag: `dlh-${today}`,
    });
  }, [today, lines]);
  return null;
}
