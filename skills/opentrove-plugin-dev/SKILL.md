---

name: opentrove-plugin-dev
description: Guides coding agents through extending OpenTrove - writing @opentrove/core plugins, declaring category attribute schemas, registering trust signals, and testing extensions following OpenTrove's monorepo conventions. Use when a developer wants to build a plugin, add a marketplace category, or extend the platform.
license: MIT
metadata:
version: 0.1.0
standard: agentskills.io/1.3.4
compat: - "@opentrove/core >= 0.2.0"
---

# OpenTrove Plugin Development

This skill helps coding agents extend OpenTrove correctly: plugins, category
attribute schemas, trust signals, and tests that follow repository
conventions.

## Prerequisites

- Read the repository `AGENTS.md` first: Biome (no ESLint/Prettier), Vitest,
  Conventional Commits with enforced scopes, and the dev-to-main flow.
- Plugin APIs land in Phase 2; the shape below is the reserved contract
  from `@opentrove/core`.

## Anatomy of a plugin

```ts
import { defineOpenTroveConfig } from "@opentrove/core";

export default defineOpenTroveConfig({
  name: "opentrove-marketplace",
  currencies: ["USD", "ETB"],
  plugins: [
    {
      name: "opentrove-plugin-vehicles",
      version: "0.1.0",
      // Phase 2: categories, attribute schemas, trust signals, hooks.
    },
  ],
});
```

Every plugin is:

- **Declarative** - a plain object returned (not constructed) so it can be
  statically analyzed and diffed by the admin control plane.
- **Namespaced** - names start with `opentrove-plugin-` for first-party or
  `<org>-plugin-<thing>` for third parties.
- **Versioned** - semver; breaking attribute changes must bump a major.

## Declaring a category with an attribute schema

1. Register the category (name, icon suggestion, listing template).
2. Declare attributes with explicit types, units, and validation. Use
   primitives the schema builder supports (string, number, enum, boolean,
   measurement with unit, multi-select).
3. Mark exactly one attribute as the price anchor if pricing is derived.
4. Attribute schemas are validated server-side; clients only render them.

## Registering trust signals

- Trust signals return a score contribution and a rationale string.
- Signals must degrade gracefully when their data is missing (return zero
  with a "no-data" rationale rather than throwing).

## Testing conventions

- Add tests next to the source as `src/__tests__/*.test.ts`.
- Test the declarative output (frozen config, schema shape) - do not test
  framework internals.
- Run `pnpm test` from the repository root; it discovers all workspaces.
- Type checks must pass with `noUncheckedIndexedAccess` enabled: guard every
  index access.

## Definition of done for a plugin change

1. `pnpm lint:ci` passes.
2. `pnpm typecheck` passes.
3. `pnpm test` passes, including new tests for every attribute schema and
   trust signal added.
4. Commit with `feat(core): add <plugin> plugin` (or scope `db`/`api` when
   touching those packages).
