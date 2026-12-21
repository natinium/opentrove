<p align="center">
  <img src="assets/opentrove-banner.svg" alt="opentrove — Open-source local commerce, refined." width="100%" />
</p>

# opentrove

> Open-source peer-to-peer classifieds — hybrid Postgres search, a trust
> engine, an admin control plane, and a dual-role MCP server. MIT.

[![CI](https://github.com/natinium/opentrove/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/natinium/opentrove/actions/workflows/ci.yml)
[![Next.js 16](https://img.shields.io/badge/Next.js%2016.5-000000?logo=next.js&logoColor=white)](https://nextjs.org)
[![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.base.json)
[![Neon Postgres](https://img.shields.io/badge/Postgres%2018-Neon-00E599?logo=neon&logoColor=white)](https://neon.tech)
[![Better Auth](https://img.shields.io/badge/auth-Better%20Auth-6C47FF)](https://better-auth.com)
[![MCP](https://img.shields.io/badge/Model%20Context%20Protocol-dual--role-7548D2)](https://modelcontextprotocol.io)
[![License: MIT](https://img.shields.io/badge/license-MIT-4F46E5.svg)](LICENSE)

**Try it live:**

|                           |                                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Landing page              | <https://opentrove-web.vercel.app>                                                                                 |
| Marketplace (/explore)    | <https://opentrove-web.vercel.app/explore>                                                                         |
| Docs portal               | <https://opentrove-docs.vercel.app/docs>                                                                           |
| Interactive API reference | <https://opentrove-docs.vercel.app/docs/api-reference>                                                             |
| For AI agents             | <https://opentrove-docs.vercel.app/llms.txt> · [`/llms-full.txt`](https://opentrove-docs.vercel.app/llms-full.txt) |

Demo logins are 1-click on the sign-in page (user, buyer, and admin) — every
listings row you see, from `AD-4821` to the flagged scam `AD-4777`, is a real
row in Neon Postgres behind a real Vercel deployment.

## Why another marketplace stack?

|                                                                | **opentrove**                      | Osclass                    | WordPress + plugins | Medusa / Saleor     | Sharetribe      |
| -------------------------------------------------------------- | ---------------------------------- | -------------------------- | ------------------- | ------------------- | --------------- |
| Model                                                          | Listings-first P2P classifieds     | Classifieds (PHP, EOL-era) | CMS bolt-on         | Cart-first commerce | SaaS lease      |
| Trust engine (risk scores, scam keywords, price-anomaly guard) | ✅ built-in                        | ❌                         | ❌                  | ❌                  | partial, closed |
| Dual-role MCP for AI agents                                    | ✅ 25 tools, 5 resources           | ❌                         | ❌                  | ❌                  | ❌              |
| Typed SDK + OpenAPI 3.1                                        | ✅ generated, CI-parity-tested     | ❌                         | ❌                  | ✅                  | ❌              |
| Source access & self-host                                      | ✅ MIT                             | ✅                         | ✅                  | ✅                  | ❌              |
| Modern runtime                                                 | Next.js 16, React 19, Postgres 18  | PHP/MySQL                  | PHP                 | Node                | closed          |
| Running cost floor                                             | $0 (Vercel Hobby + Neon free tier) | VPS                        | VPS                 | VPS                 | $39+/mo         |

## Measured, not promised

All numbers below are real measurements (see
[BENCHMARKS.md](BENCHMARKS.md) for methodology and reproduction commands):

| Area                                             | Result                                                                        |
| ------------------------------------------------ | ----------------------------------------------------------------------------- |
| Exact full-text search @ 1,000 listings          | **0.30 ms** server-side P50 (GIN tsvector)                                    |
| Typo-recovery search (`"Makbook"` → MacBook Pro) | **6.15 ms** server-side P50 (`pg_trgm`)                                       |
| JSONB attribute filter + keyset pagination       | **0.20 ms** server-side P50                                                   |
| Trust engine on 50 adversarial/legit cases       | **precision 1.000 · recall 0.880 · F1 0.936**                                 |
| Storefront SSR                                   | **11 ms** p50 · FCP ≈150 ms · LCP ≈360 ms                                     |
| `/llms.txt` / `/llms-full.txt` (7.3 MB corpus)   | **11 ms / 96 ms** p50                                                         |
| Quality gates                                    | **202 Vitest tests + 22 Playwright E2E journeys**, lint/typecheck/build clean |

## Architecture

```mermaid
graph LR
  subgraph Apps
    WEB[apps/web<br/>Next.js 16 · cacheComponents<br/>storefront + admin + REST v1]
    DOCS[apps/docs<br/>Fumadocs portal<br/>OpenAPI reference · llms.txt]
  end
  subgraph Packages
    CORE[@opentrove/core<br/>config engine · plugins · trust scoring]
    DB[@opentrove/db<br/>Drizzle schema · migrations · seed]
    CLIENT[@opentrove/client<br/>typed SDK]
    MCP[@opentrove/mcp<br/>dual-role JSON-RPC server]
  end
  subgraph Infrastructure
    NEON[(Neon Postgres 18<br/>tsvector + pg_trgm)]
    BLOB[Vercel Blob v2<br/>presigned uploads]
  end

  WEB --> CORE
  WEB --> DB
  WEB --> CLIENT
  MCP --> CORE
  MCP --> DB
  WEB --> MCP
  CORE --> DB
  DB --> NEON
  WEB --> BLOB
```

The whole platform is configured through one declarative call:

```ts
// packages/core — the entire runtime contract
const opentrove = defineOpenTroveConfig({
  moderation: { mode: "risk_gated", autoApproveVerified: true },
  trustEngine: { anomalyDropPercent: 65, duplicateSimilarity: 0.75 },
  currencies: { base: "USD", supported: ["USD", "ETB", "EUR", "GBP"] },
  plugins: [trustEnginePlugin(), featuredBoostsPlugin(), webhooksPlugin(), announcementsPlugin()],
});
```

Plugins extend the REST surface **and** the AI surface:

```ts
// apps/web/src/opentrove.config.ts — any OpenTrovePlugin can ship MCP tools
export const myPlugin: OpenTrovePlugin = {
  id: "loyalty",
  hooks: {
    async beforeListingCreate(ctx) {
      /* score, gate, or enrich */
    },
  },
  endpoints: {
    "/loyalty/summary": {
      method: "GET",
      async handler(ctx) {
        return ok(await summary(ctx));
      },
    },
  },
  mcpTools: [
    {
      name: "loyalty_points",
      description: "Read the signed-in user's loyalty balance",
      inputSchema: { type: "object", properties: {} },
      async handler(ctx) {
        return { points: await pointsFor(ctx.actor) };
      },
    },
  ],
};
```

Connect an AI agent over the Model Context Protocol:

```jsonc
// any MCP client config — Streamable HTTP with an ot_ API key
{
  "mcpServers": {
    "opentrove": {
      "url": "https://opentrove-web.vercel.app/api/mcp",
      "headers": { "x-api-key": "ot_your_key_here" }
    }
  }
}
```

## Monorepo map

| Path              | Package             | Purpose                                                                                           |
| ----------------- | ------------------- | ------------------------------------------------------------------------------------------------- |
| `apps/web`        | `web`               | Storefront + ops control plane — Next.js 16 (App Router, Turbopack, `cacheComponents`), shadcn/ui |
| `apps/docs`       | `docs`              | Documentation portal — Next.js 16 + Fumadocs, interactive OpenAPI reference, `/llms.txt`          |
| `packages/core`   | `@opentrove/core`   | Declarative config, plugin & trust engines, hybrid search service, currency, storage              |
| `packages/db`     | `@opentrove/db`     | Neon Postgres 18 + Drizzle, generated `tsvector`, `pg_trgm` indexes, idempotent seed              |
| `packages/client` | `@opentrove/client` | Typed SDK for REST API v1                                                                         |
| `packages/mcp`    | `@opentrove/mcp`    | Dual-role MCP server (Streamable HTTP + stdio)                                                    |
| `skills/`         | —                   | Agent skills: `opentrove-user`, `opentrove-admin`, `opentrove-plugin-dev`                         |

## Quick start

```bash
git clone https://github.com/natinium/opentrove.git
cd opentrove
pnpm install
pnpm dev
```

- Landing page: <http://localhost:3000>
- Marketplace: <http://localhost:3000/explore>
- Docs portal: <http://localhost:3001/docs>

```bash
pnpm build        # production build for every workspace
pnpm typecheck    # strict TypeScript across the monorepo
pnpm lint:ci      # Biome lint + format checks (CI mode)
pnpm test         # full Vitest suite (202 tests)
pnpm test:e2e     # Playwright journeys against a deployed target
pnpm bench:db     # database + trust-engine benchmarks
pnpm bench:http   # HTTP/serverless benchmarks against a deployed target
```

## 5-minute deploy ($0)

1. **Neon** — create a free project at [neon.tech](https://neon.tech), note
   the _pooled_ connection string for `DATABASE_URL` and the direct one for
   `DATABASE_URL_UNPOOLED`.
2. **Blob** — in your Vercel dashboard → project → Storage → create a Vercel
   Blob store (or skip: the app falls back to demo photo tiles).
3. **Migrate + seed** (locally, pointed at your Neon branch):

   ```bash
   pnpm install
   echo "DATABASE_URL=...pooleo..." >> .env.local
   echo "DATABASE_URL_UNPOOLED=...direct..." >> .env.local
   echo "BETTER_AUTH_SECRET=$(openssl rand -hex 32)" >> .env.local
   pnpm --filter @opentrove/db db:migrate && pnpm --filter @opentrove/db db:seed
   ```

4. **Vercel** — import this repo twice: `opentrove-web` (Root Directory
   `apps/web`) and `opentrove-docs` (Root Directory `apps/docs`). Add the env
   vars above to each, plus `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_DOCS_URL`, and
   `NEXT_PUBLIC_SHOW_DEMO_LOGIN=true` for the showcase buttons.
5. **Ship** — push to `main`. CI runs lint, typecheck, 202 tests, and a full
   Turborepo build before the deploy lands.

Full details: [DEPLOYMENT.md](DEPLOYMENT.md) ·
[docs portal](https://opentrove-docs.vercel.app/docs).

## Contributing

- Conventional Commits are enforced: `<type>(<scope>): <subject>`, with
  scopes limited to the workspace vocabulary (`web`, `docs`, `core`, `db`,
  `client`, `mcp`, `repo`, `ci`, `skills`, ...).
- Active development happens on `dev`; `main` is the release branch.
- Before opening a PR: `pnpm lint:ci && pnpm typecheck && pnpm test && pnpm build`.
- Agent rules live in [AGENTS.md](AGENTS.md); agent skills in [skills/](skills/).

## License

[MIT](LICENSE) © The opentrove Contributors
