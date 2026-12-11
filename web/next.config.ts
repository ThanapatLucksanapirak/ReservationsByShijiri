import type { NextConfig } from "next";

// Every agent / tester runs its own dev server with its own build directory:
//   NEXT_DIST_DIR=.next-<label> npx next dev -p <port>
// so parallel servers never fight over the same cache.
const distDir = process.env.NEXT_DIST_DIR || ".next";

const nextConfig: NextConfig = {
  distDir,
  // Phase 1 is a client-driven mock app (in-memory store + polling). Cache
  // Components / PPR is deliberately OFF so pages and route handlers behave
  // dynamically without Suspense boundaries. Revisit in Phase 2.
  cacheComponents: false,
  // Hide the floating dev badge: it covers the bottom tab bar on tablets.
  // (Build / runtime error overlays still appear.)
  devIndicators: false,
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
