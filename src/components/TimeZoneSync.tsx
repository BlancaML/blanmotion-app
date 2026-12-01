"use client";

// Tells the server which time zone this browser / phone is in (e.g. "America/New_York"), so "today"
// follows you when you travel. If the page was just worked out for a different time zone, it refreshes once.

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { TZ_COOKIE } from "@/lib/timezone";

export function TimeZoneSync({ serverTimeZone }: { serverTimeZone: string | null }) {
  const router = useRouter();
  useEffect(() => {
    let zone: string;
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return;
    }
    if (!zone || zone === serverTimeZone) return;
    // A year-long cookie; it only holds the zone name.
    document.cookie = `${TZ_COOKIE}=${encodeURIComponent(zone)}; path=/; max-age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    // Refresh at most once per visit (if cookies are blocked, we'd otherwise refresh forever).
    const key = `hub:tz-refreshed:${zone}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      return;
    }
    router.refresh();
  }, [serverTimeZone, router]);
  return null;
}
