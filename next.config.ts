import type { NextConfig } from "next";

// Static export (GitHub Pages). NEXT_PUBLIC_BASE_PATH is the sub-path the site is served from,
// e.g. "/suganthi-portfolio"; empty for local dev.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  images: { unoptimized: true },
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
