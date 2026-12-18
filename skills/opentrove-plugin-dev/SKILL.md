---

name: opentrove-plugin-dev
description: Guides coding agents through extending OpenTrove - writing @opentrove/core plugins with lifecycle hooks, plugin endpoint descriptors, and MCP tool contributions, declaring category attribute schemas, and testing extensions following OpenTrove's monorepo conventions. Use when a developer wants to build a plugin, add a marketplace category, contribute MCP tools, or extend the platform.
license: MIT
metadata:
version: 0.2.0
standard: agentskills.io/1.3.4
compat: - "@opentrove/core >= 0.2.0, @opentrove/mcp >= 0.2.0"
---

# OpenTrove Plugin Development

This skill helps coding agents extend OpenTrove correctly: plugins with
hooks and MCP tools, category attribute schemas, trust signals, and tests
that follow repository conventions.

## Prerequisites

- Read the repository `AGENTS.md` first: Biome (no ESLint/Prettier), Vitest,
  Conventional Commits with enforced scopes, and the dev-to-main flow.
- The live contracts: `packages/core/src/plugins/types.ts` (plugin
  interface + hook contexts), `packages/mcp/src/types.ts` (MCP tool
  types), and the canonical example `packages/core/src/plugins/announcements.ts`.

## Anatomy of a plugin

```ts
import type { OpenTrovePlugin } from "@opentrove/core";

export const myPlugin: OpenTrovePlugin<MyOptions> = {
  id: "opentrove-my-plugin", // unique, kebab-case
  name: "My OpenTrove Plugin",
  version: "0.1.0",
  optionsSchema: MyOptionsSchema, // optional Zod v4 schema
  hooks: {
    afterListingCreate: async (ctx) => {
      /* ctx.db, ctx.listing, ctx.hooks */
    },
  },
  endpoints: {
    "my-endpoint": {
      method: "POST",
      // dispatched at /api/v1/plugins/<pluginId>/my-endpoint
      handler: async (ctx) => ({ status: 200, json: { ok: true } }),
    },
  },
  mcpTools: [
    {
      name: "my_plugin_tool", // snake_case, plugin-prefixed
      description: "What it does. Admin role required.",
      roles: ["admin"], // defaults to both roles
      handler: async (input, ctx) => {
        // ctx: { db, role: "user" | "admin", actorId }
        const parsed = MySchema.safeParse(input);
        if (!parsed.success) {
          throw OpenTroveError.validation("Invalid payload", parsed.error.issues);
        }
        return { ok: true }; // returned as the tool's JSON result
      },
    },
  ],
};
```

Install it in `defineOpenTroveConfig({ ..., plugins: [...defaultOpenTrovePlugins(), myPlugin] })`
(`apps/web/src/lib/opentrove.ts`). The MCP server picks every plugin's
`mcpTools` up automatically via `instance.mcpTools` — tool names appear in
`tools/list` as `[plugin:<id>] <description>`, gated by `roles` at
`tools/list` and `tools/call` time.

Every plugin is:

- **Declarative** - a plain object (not constructed) so it can be
  statically analyzed and diffed by the admin control plane.
- **Namespaced** - ids start with `opentrove-` for first-party or
  `<org>-<thing>` for third parties; MCP tool names must be globally
  unique and snake_cased.
- **Versioned** - semver; breaking attribute or tool changes bump a major.

## Declaring a category with an attribute schema

1. Register the category row (`categories.attributeSchema`) with typed
   `CategoryAttributeDef` entries: `text`, `number` (with `min`/`max`),
   `select` (with `options`), boolean; mark `required` and `filterable`
   deliberately (e.g. electronics requires `brand`).
2. Attributes are validated server-side by
   `buildCategoryAttributeSchema` / `validateListingAttributes` before
   any listing insert — clients only render them.
3. Attribute keys feed `search_listings`' dynamic `attributes` filters.

## Registering trust signals

- Signals run inside the trust-engine plugin (`beforeListingCreate` /
  risk scoring) and must return a score contribution plus rationale
  strings that land in `listings.riskReasons`.
- Signals must degrade gracefully when their data is missing (return zero
  with a "no-data" rationale rather than throwing).

## Testing conventions

- Add tests next to the source as `src/__tests__/*.test.ts`; wire new
  packages into the root `vitest.config.ts` projects glob.
- Integration suites load the repo-root `.env.local` with a package-local
  `src/__tests__/vitest.setup.ts` and self-skip without `DATABASE_URL`
  (see `packages/mcp/src/__tests__/` for the canonical pattern).
- Test the declarative output (frozen config, schema shape) and MCP tool
  gating (role/scope filters, validation errors) — do not test framework
  internals.
- Run `pnpm test` from the repository root; it discovers all workspaces.
- Type checks must pass with `noUncheckedIndexedAccess` enabled: guard every
  index access.

## Definition of done for a plugin change

1. `pnpm lint:ci` passes.
2. `pnpm typecheck` passes.
3. `pnpm test` passes, including new tests for every attribute schema,
   trust signal, and MCP tool added.
4. Commit with `feat(core): add <plugin> plugin` (or scope `db`/`web`/`mcp`
   when touching those packages).
