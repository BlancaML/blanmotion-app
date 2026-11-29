import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "Cache Components" is a newer Next.js 16 feature. We keep it OFF so every
  // page simply reads fresh data on each visit, which is easier to follow.
  cacheComponents: false,
  // better-sqlite3 is a native add-on used only with DATA_BACKEND=sqlite (local). Keep it out of the
  // bundle; it's only loaded (dynamically) when SQLite is chosen, so Cloudflare never needs it.
  serverExternalPackages: ["better-sqlite3"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
