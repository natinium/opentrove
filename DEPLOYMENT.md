# DEPLOYMENT.md - Vercel & CI/CD Configuration

This document captures the exact delivery configuration for opentrove
Phase 1: two Vercel projects gated to `main`, and a single GitHub Actions
pipeline that keeps both `main` and `dev` green.

## GitHub Actions CI

Workflow: [`.github/workflows/ci.yml`](.github/workflows/ci.yml)

- **Triggers:** `push` to `main`/`dev`, and `pull_request` targeting
  `main`/`dev`.
- **Environment:** Ubuntu runner, Node.js 22, pnpm version resolved from
  the `packageManager` field in `package.json`, pnpm store cached.
- **Steps (in order):**
  1. `pnpm install --frozen-lockfile`
  2. `pnpm lint:ci` (Biome CI across all workspaces)
  3. `pnpm typecheck` (strict `tsc --noEmit` across all workspaces)
  4. `pnpm test` (root Vitest `test.projects` suite)
  5. `pnpm build` (Turborepo build of packages, `apps/web`, `apps/docs`,
     including Fumadocs MDX generation)

Phase 1 apps need no build-time environment variables; the workflow sets
`NEXT_TELEMETRY_DISABLED=1` only. Future phases add their env vars to the
Vercel projects (see the table below) — never to the workflow file.

## Vercel projects

Both projects are linked to the GitHub repository `natinium/opentrove`:

| Project          | Root directory | Framework | Production branch | Production URL                      |
| ---------------- | -------------- | --------- | ----------------- | ----------------------------------- |
| `opentrove-web`  | `apps/web`     | Next.js   | `main`            | <https://opentrove-web.vercel.app>  |
| `opentrove-docs` | `apps/docs`    | Next.js   | `main`            | <https://opentrove-docs.vercel.app> |

Vercel auto-detects the pnpm workspace from the repository root lockfile and
installs the full monorepo before building each app in its root directory.

### Build gate (Ignored Build Step): production = `main` only, previews on

Both projects define the identical Ignored Build Step command (Phase 7):

```sh
if [ "$VERCEL_ENV" = "production" ]; then
  if [ "$VERCEL_GIT_COMMIT_REF" = "main" ]; then exit 1; else exit 0; fi
else
  exit 1
fi
```

Semantics of the Vercel gate: exit code **0 skips** the build, any non-zero
exit code **proceeds**. Therefore:

- **Production deployments** build only when the pushed branch is `main`;
  pushes of `dev` or any PR branch to production are skipped.
- **Preview deployments** (`VERCEL_ENV=preview`) always proceed — every
  `dev` push produces a branch preview at
  `https://opentrove-web-git-dev-natinium.vercel.app` and
  `https://opentrove-docs-git-dev-natinium.vercel.app` so the full app and
  portal stay reviewable before the Phase 8 cutover.
- Preview env vars are scoped to the **preview** target only and point at
  the Neon `dev` branch — production env stays untouched and empty until
  the Phase 8 release (the owner pastes production credentials then).

The gate is configured through the project settings (`PATCH
/v9/projects/<name>` with `commandForIgnoringBuildStep`), which is the only
reliable, dashboard-visible way to persist it (it is not a `vercel.json`
field).

### Environment variables

| Variable                                       | Scope             | Phase | Notes                                  |
| ---------------------------------------------- | ----------------- | ----- | -------------------------------------- |
| `DATABASE_URL`                                 | web (+ api later) | 2     | Neon Postgres connection string        |
| `BETTER_AUTH_SECRET` / `BETTER_AUTH_URL`       | web               | 3     | Better Auth (cookie + bearer + apiKey) |
| `NEXT_PUBLIC_APP_URL` / `NEXT_PUBLIC_DOCS_URL` | both apps         | 3+    | Public URLs after first deploy         |
| `BLOB_READ_WRITE_TOKEN`                        | web               | 4     | Vercel Blob for listing media          |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`     | web (preview)     | 3+    | Admin seeding                          |
| `CRON_SECRET`                                  | web               | 5     | Protects scheduled admin tasks         |

Until a phase lands, its variables stay unset — Phase 1 builds are fully
static.

## Release flow

1. Work lands on `dev` (or feature branches merged into `dev`).
2. CI must be green on `dev` (lint, typecheck, test, build). Vercel is idle.
3. `dev` is merged into `main` (merge commit follows Conventional Commits,
   e.g. `chore(repo): merge dev into main for phase 1 release`).
4. CI runs on `main`; both Vercel projects build and deploy to production.
5. The live URLs are verified (`/` for the storefront, `/docs` for the
   portal, `/api/search?query=...` for the docs search API).

## Neon Postgres

- Organization: `org-jolly-credit-87720131`
- Project: `fragrant-mode-39194384` ("opentrove")
- Branch policy: `production` branch hosts the production database; `dev`
  and feature branches get isolated Neon branches in Phase 2.
- The `neon.ts` policy at the repository root declares the `postgres`
  service; `neon deploy` provisions it and writes `DATABASE_URL` to
  `.env.local` (gitignored). Nothing is wired into app code until Phase 2.
