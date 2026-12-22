import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    // Live Neon suites dial WebSocket pools per worker; cap the burst.
    maxWorkers: 4,
    // Live Neon `dev` suites (api v1, auth, MCP) run migrations + seeds in
    // beforeAll hooks over WebSocket-backed pooled Postgres; the 10s default
    // hook timeout is too tight behind a cold Neon compute.
    hookTimeout: 90_000,
    testTimeout: 60_000,
  },
});
