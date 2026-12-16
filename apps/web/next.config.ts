import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* OpenTrove workspace packages ship TypeScript source and are compiled here. */
  transpilePackages: ["@opentrove/core", "@opentrove/db", "@opentrove/client", "@opentrove/mcp"],
  cacheComponents: true,
  partialPrefetching: true,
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
