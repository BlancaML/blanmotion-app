// The "app card" phones read when you choose "Add to Home Screen" / "Install app":
// name, icon, colours, and that it opens full screen (no browser bar).

import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Daily & Life Hub",
    short_name: "Life Hub",
    description: "Habits, plans, places and ideas in one calm place.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f5f2",
    theme_color: "#f7f5f2",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // Android crops icons into circles / squircles: this one keeps the leaf inside the safe area.
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Today", url: "/", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Planner", url: "/planner", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Habits", url: "/habits", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
