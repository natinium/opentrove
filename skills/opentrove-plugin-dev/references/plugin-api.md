# Plugin API quick reference (`@opentrove/core` 0.2.0)

Authoritative source: `packages/core/src/plugins/types.ts`.
Canonical example: `packages/core/src/plugins/announcements.ts`
(hooks + endpoint + two MCP tools, one per role).

## OpenTrovePlugin

| Field            | Type                                | Purpose                                                  |
| ---------------- | ----------------------------------- | -------------------------------------------------------- |
| `id`             | `string`                            | unique plugin id, e.g. `opentrove-my-plugin`             |
| `name`           | `string`                            | human-readable name                                      |
| `version`        | `string`                            | semver                                                   |
| `optionsSchema?` | `z.ZodType<TOptions>`               | validated plugin options                                 |
| `hooks?`         | `OpenTroveHooks`                    | lifecycle hooks (below)                                  |
| `endpoints?`     | `Record<string, PluginEndpointDef>` | dispatched under `/api/v1/plugins/<pluginId>/<endpoint>` |
| `mcpTools?`      | `PluginMcpToolDef[]`                | contributions to `tools/list`                            |

## Lifecycle hooks (`OpenTroveHooks`)

| Hook                       | Context                                                              | Mutability                              |
| -------------------------- | -------------------------------------------------------------------- | --------------------------------------- |
| `beforeListingCreate`      | `ListingHookContext` (input, seller, category, settings)             | returns `ListingHookMutation[]` patches |
| `afterListingCreate`       | `ListingAfterContext` (listing, seller, category, settings, `hooks`) | side effects only (announce, webhook)   |
| `beforeModerationDecision` | `ModerationHookContext`                                              | guard/veto                              |
| `afterModerationDecision`  | `ModerationAfterContext`                                             | side effects                            |
| `onReportSubmitted`        | `ReportHookContext`                                                  | side effects                            |
| `onBoostPaid`              | `BoostHookContext` (listing, transaction, tier)                      | side effects                            |
| `afterKycVerified`         | `KycAfterContext`                                                    | side effects                            |

First-party plugins to study: `trust-engine` (risk scoring +
`beforeListingCreate`), `featured-boosts` (`onBoostPaid`, featured tiers),
`webhooks` (HMAC signing + dispatch), `announcements` (endpoint + MCP
tools).

## PluginMcpToolDef

```ts
interface PluginMcpToolDef {
  name: string; // globally unique, snake_case
  description: string;
  roles?: Array<"user" | "admin">; // default: both
  handler: (input: unknown, ctx: McpToolContext) => Promise<unknown>;
}
interface McpToolContext {
  db: OpenTroveDatabase;
  role: "user" | "admin"; // staff actors are "admin"
  actorId?: string | null;
}
```

Rules enforced by the MCP server (`packages/mcp/src/server.ts`):

- Tools are merged into `tools/list` with a `[plugin:<id>]` description
  prefix; `roles` gate visibility and invocation.
- Plugin tools are role-gated only (no scope string) — validate input in
  the handler and throw `OpenTroveError.validation` for bad payloads
  (surfaces as an `isError` tool result).
- Keep handlers fast and side effects audited: write `audit_logs` rows for
  state changes using the `AUD-` public-id convention.

## Endpoint descriptors (PluginEndpointDef)

Endpoints receive `PluginEndpointContext` (`ctx.db`, `ctx.actor`,
`ctx.body`, `ctx.params`) and return `{ status, json }`. They dispatch at
`/api/v1/plugins/<pluginId>/<endpointName>` through the plugin endpoint
router in `apps/web/src/app/api/v1/plugins/[...slug]/route.ts`.
