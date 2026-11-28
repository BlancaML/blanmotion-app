import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "Cache Components" is a newer Next.js 16 feature. We keep it OFF so every
  // page simply reads fresh data on each visit, which is easier to follow.
  cacheComponents: false,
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
