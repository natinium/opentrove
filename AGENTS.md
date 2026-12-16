# AGENTS.md - Coding Agent Rules for opentrove

This document defines the conventions every coding agent (and human
contributor) must follow while working in this repository.

## Repository layout

```text
opentrove/
├── apps/
│   ├── web/        # Storefront (Next.js 16, App Router, Turbopack, shadcn/ui)
│   └── docs/       # Documentation portal (Next.js 16 + Fumadocs)
├── packages/
│   ├── core/       # @opentrove/core - declarative config + plugin/trust engines
│   ├── db/         # @opentrove/db - Neon Postgres + Drizzle ORM
│   ├── client/     # @opentrove/client - typed REST API v1 SDK
│   └── mcp/        # @opentrove/mcp - dual-role MCP server (users + admins)
├── skills/         # Agent skills (open agentskills.io SKILL.md standard)
├── assets/         # Brand assets (faceted gem logo, README banner)
└── .github/        # CI workflows and issue/PR templates
```

## Commands

`pnpm` is the only package manager (enforced via `packageManager` in
`package.json`). Always run commands from the repository root:

- `pnpm install` - install all workspace dependencies
- `pnpm dev` - start every workspace in dev mode (Turborepo)
- `pnpm build` - production build for every workspace
- `pnpm typecheck` - strict TypeScript checks (tsc --noEmit)
- `pnpm lint` / `pnpm lint:fix` - Biome check / auto-fix
- `pnpm lint:ci` - Biome in CI mode (use this in verification)
- `pnpm test` / `pnpm test:watch` - Vitest across the monorepo

## Linting and formatting: Biome v2 only

- Biome is the single linter and formatter. **There is no ESLint and no
  Prettier in this repository - do not add them.**
- The configuration lives in `biome.json` at the repository root.
- Biome uses `files.includes` (v2 syntax) and honors `.gitignore`.
- Tailwind v4 directives in CSS (`@theme inline`, `@custom-variant`) are
  parsed via `css.parser.tailwindDirectives`.
- Imports are auto-organized (`assist.actions.source.organizeImports`).

## Testing: Vitest

- Vitest is configured at the root with `test.projects` (the modern
  replacement for the deprecated `vitest.workspace.ts`).
- Every workspace under `apps/*` and `packages/*` must ship its own
  `vitest.config.ts` and at least one real test.
- Run the entire suite with `pnpm test` before declaring work done.
- Component tests for `apps/web` run in `jsdom` with `@testing-library/react`.

## Commits: Conventional Commits with enforced scopes

All commits are validated by commitlint (husky `commit-msg` hook):

- Format: `<type>(<scope>): <subject>`
- Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`,
  `build`, `ci`, `chore`, `revert`
- Scopes are **mandatory** and must be one of: `repo`, `ci`, `deps`, `core`,
  `db`, `auth`, `storage`, `web`, `ui`, `admin`, `api`, `client`, `mcp`,
  `docs`, `skills`, `tests`
- Headers are limited to 72 characters.

Examples:

- `feat(web): add opentrove deep nebula theme and shadcn setup`
- `chore(repo): bootstrap opentrove turborepo and tooling`
- `fix(core): guard trust engine against empty scores`

## Branching and deployment flow

- `main` is the release branch. **Only `main` deploys to Vercel Production**
  (enforced by the Ignored Build Step on both Vercel projects).
- All active development lands on `dev` (or feature branches merged into
  `dev`).
- Releases are merged `dev -> main` only when CI is green on `dev`.
- GitHub Actions runs lint, typecheck, tests, and build on `main`, `dev`, and
  all PRs targeting them.

## Security rules (non-negotiable)

1. Always verify authentication and authorization on the server. Never
   trust client-side checks or client-submitted identity fields.
2. Never trust client inputs: validate and coerce everything against
   schemas (`@opentrove/core` contracts) before use.
3. Secrets never live in code. Copy `.env.example` to `.env.local` for local
   secrets; `.env*` files are gitignored.
4. Do not weaken strictness settings (`strict`, `noUncheckedIndexedAccess`).
5. Never commit credentials, tokens, or connection strings.

## Phase scope guard

opentrove ships in phases. Respect the phase boundaries described in
`README.md` and the roadmap. Unless a task explicitly asks for it, do not
implement functionality belonging to a later phase (database schemas, auth
flows, marketplace CRUD, MCP business logic, and so on).

## Agent skills

Codified agent workflows live in `skills/` following the open
`agentskills.io` `SKILL.md` standard:

- `skills/opentrove-user/SKILL.md` - buyer and seller workflows
- `skills/opentrove-admin/SKILL.md` - admin ops workflows
- `skills/opentrove-plugin-dev/SKILL.md` - plugin and extension development
