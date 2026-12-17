<p align="center">
  <img src="assets/opentrove-banner.svg" alt="opentrove — Open-source local commerce, refined." width="100%" />
</p>

# opentrove

> Open-source local commerce, refined.

`opentrove` is a modular, plugin-driven, open-source peer-to-peer classifieds
platform: a storefront, an independent documentation portal, a typed SDK, a
dual-role MCP server (regular Buyers/Sellers **and** Admin Ops), and agent
skills — engineered in one pnpm + Turborepo monorepo.

[![CI](https://github.com/natinium/opentrove/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/natinium/opentrove/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-4F46E5.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20.9-010094.svg)](package.json)
[![pnpm](https://img.shields.io/badge/pnpm-workspace-261598.svg)](pnpm-workspace.yaml)

## Live

- Storefront: <https://opentrove-web.vercel.app>
- Docs portal: <https://opentrove-docs.vercel.app>

## Highlights

- **Marketplace core** — plugin-driven trust engine, moderation pipeline,
  escrow-ready transactions, and hybrid full-text + typo-tolerant search on
  Neon Postgres.
- **Auth & API platform** — Better Auth (email + phone OTP, API keys, bearer
  sessions) in front of a typed REST API v1 with an OpenAPI 3.1 document and
  a first-class `@opentrove/client` SDK.
- **Live multi-currency** — `USD`, `ETB`, `EUR`, `GBP` baked into the core
  contracts from day one.
- **Monorepo quality gates** — Biome v2, Husky + lint-staged, Commitlint with
  an enforced scope vocabulary, and Vitest via modern `test.projects`.
- **Fumadocs portal** — `apps/docs` ships Orama-powered search and will grow
  into the full reference (Phase 7).
- **Agent-first** — dual-role MCP server (`@opentrove/mcp`) plus agent skills
  following the open `agentskills.io` `SKILL.md` standard.

## Monorepo map

| Path              | Package             | Purpose                                                                           |
| ----------------- | ------------------- | --------------------------------------------------------------------------------- |
| `apps/web`        | `web`               | Storefront — Next.js 16 (App Router, Turbopack) with shadcn/ui                    |
| `apps/docs`       | `docs`              | Documentation portal — Next.js 16 + Fumadocs                                      |
| `packages/core`   | `@opentrove/core`   | Declarative config, plugin & trust engine, hybrid search, currency, storage       |
| `packages/db`     | `@opentrove/db`     | Neon Postgres 18 + Drizzle, `tsvector` + `pg_trgm`, Better Auth-compatible schema |
| `packages/client` | `@opentrove/client` | Typed SDK for REST API v1 (Phase 3)                                               |
| `packages/mcp`    | `@opentrove/mcp`    | Dual-role MCP server: Buyers/Sellers + Admin Ops (Phase 6)                        |
| `skills/`         | —                   | Agent skills: `opentrove-user`, `opentrove-admin`, `opentrove-plugin-dev`         |
| `assets/`         | —                   | Brand assets: faceted gem logo and README banner                                  |

## Tech stack

- **Runtime:** Node.js >= 20.9, pnpm workspaces, Turborepo
- **Web:** Next.js 16 (App Router, Turbopack, Cache Components), React 19,
  Tailwind CSS v4, shadcn/ui (radix + Nova), Lucide icons
- **Docs:** Fumadocs (`fumadocs-core` / `fumadocs-ui` / `fumadocs-mdx`)
- **Quality:** Biome v2, Vitest (`test.projects`), Husky, lint-staged,
  Commitlint
- **Data (Phase 2):** Neon Postgres, Drizzle ORM, `pg_trgm` + full-text search
- **Delivery:** GitHub Actions CI, Vercel (`main`-only production deploys)

## Quick start

```bash
git clone https://github.com/natinium/opentrove.git
cd opentrove
pnpm install
pnpm dev
```

- Storefront: http://localhost:3000
- Docs portal: http://localhost:3001/docs

Other commands (run from the root):

```bash
pnpm build        # production build for every workspace
pnpm typecheck    # strict TypeScript across the monorepo
pnpm lint:ci      # Biome lint + format checks (CI mode)
pnpm test         # full Vitest suite
```

See the docs portal's [Introduction](https://opentrove-docs.vercel.app/docs)
for package-manager alternatives (`npm`, `bun`) and Docker plans.

## Database (Neon Postgres)

Local development runs against the Neon `dev` branch — the `production`
branch stays untouched until release. Pull credentials once with the Neon
CLI (`neon env pull --branch dev --file .env.local`), then:

```bash
pnpm --filter @opentrove/db db:generate   # generate migration SQL from Drizzle schema
pnpm --filter @opentrove/db db:migrate    # apply migrations (unpooled connection)
pnpm --filter @opentrove/db db:seed       # idempotent demo dataset (run twice, no dupes)
pnpm --filter @opentrove/db db:studio     # browse data with Drizzle Studio
```

The seed loads an idempotent demo dataset: 7 users (admin + 6 demo
sellers), 6 categories with dynamic attribute schemas, 5 locations, 12
listings (`AD-4821` … `AD-4777`, including pending and flagged scam items),
conversations, reports, transactions, webhooks, and audit logs.

Integration tests self-skip when `DATABASE_URL` is absent (CI); locally they
run for real against the `dev` branch — including `pg_trgm` typo-tolerant
search ("Makbook" finds the MacBook) and JSONB attribute filters.

## Deployment

Two Vercel projects are linked to this repository:

- **opentrove-web** (root directory `apps/web`) — the storefront
- **opentrove-docs** (root directory `apps/docs`) — the documentation portal

**Only `main` builds and deploys to Vercel Production.** Pushes to `dev` and
PR branches are skipped by the Ignored Build Step on both projects, while
GitHub Actions keeps both branches green. See
[DEPLOYMENT.md](DEPLOYMENT.md) for the full configuration.

## Contributing

- Conventional Commits are enforced: `<type>(<scope>): <subject>`, with
  scopes limited to the workspace vocabulary (`web`, `docs`, `core`, `db`,
  `client`, `mcp`, `repo`, `ci`, `skills`, ...).
- Active development happens on `dev`; `main` is the release branch.
- Before opening a PR: `pnpm lint:ci && pnpm typecheck && pnpm test && pnpm build`.
- Agent rules live in [AGENTS.md](AGENTS.md); agent skills in [skills/](skills/).

## License

[MIT](LICENSE) © The opentrove Contributors
