/**
 * Commitlint configuration for the opentrove monorepo.
 *
 * Extends the Conventional Commits config and enforces an opentrove scope
 * vocabulary so every commit maps cleanly onto a workspace or concern.
 * @see {@link https://conventionalcommits.org}
 */
export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "type-enum": [
      2,
      "always",
      [
        "feat",
        "fix",
        "docs",
        "style",
        "refactor",
        "perf",
        "test",
        "build",
        "ci",
        "chore",
        "revert",
      ],
    ],
    // Every commit must carry a scope from the opentrove vocabulary.
    "scope-empty": [2, "never"],
    "scope-enum": [
      2,
      "always",
      [
        "repo",
        "ci",
        "deps",
        "core",
        "db",
        "auth",
        "storage",
        "web",
        "ui",
        "admin",
        "api",
        "client",
        "mcp",
        "docs",
        "skills",
        "tests",
      ],
    ],
    "header-max-length": [2, "always", 72],
  },
};
