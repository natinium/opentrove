import { defineConfig } from "vitest/config";

/**
 * Root Vitest configuration using `test.projects` (modern replacement for the
 * deprecated vitest.workspace.ts). Every workspace under apps/* and packages/*
 * that ships a vitest.config.ts is discovered as a test project.
 */
export default defineConfig({
  test: {
    projects: ["apps/*", "packages/*"],
    passWithNoTests: true,
  },
});
