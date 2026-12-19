import { createMDX } from "fumadocs-mdx/next";

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  transpilePackages: ["@opentrove/core"],
  // The OpenAPI artifact is read from disk at build time by the openapi
  // server; make sure it is traced into any function bundle that re-reads it
  // at runtime (e.g. the OpenAPI playground document resolution).
  outputFileTracingIncludes: {
    "/**": ["./openapi/**"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withMDX(config);
