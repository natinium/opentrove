/**
 * Vitest setup: load Neon credentials from the repo root `.env.local` so
 * integration tests can run against the Neon `dev` branch. Paths resolve
 * relative to THIS FILE so the suite works identically when run from the
 * package directory or the monorepo root. Missing files (CI) fall
 * through silently and integration suites self-skip.
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

// packages/<pkg>/src/__tests__/ -> repo root
const repoRoot = new URL("../../../../", import.meta.url);

for (const file of [".env.local", ".env"]) {
  const envUrl = new URL(file, repoRoot);
  if (existsSync(envUrl)) {
    config({ path: fileURLToPath(envUrl), override: true });
  }
}
