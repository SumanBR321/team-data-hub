import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Builds a small self-contained server (.next/standalone) for the Docker image.
  output: "standalone",
  // Tailwind CSS v4 runs as a Turbopack loader on every .css file.
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"] },
    },
  },
};

export default nextConfig;
