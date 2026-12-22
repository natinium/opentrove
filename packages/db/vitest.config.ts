import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    maxWorkers: 4,

    environment: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["src/__tests__/vitest.setup.ts"],
    // Real-Postgres integration suites (Neon dev branch) need headroom for
    // TLS handshakes, migrations, and seeds over the network.
    hookTimeout: 90_000,
    testTimeout: 60_000,
  },
});
