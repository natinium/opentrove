/**
 * Phase 9A dev re-seed over the Neon HTTP driver (port 443 — the harness
 * blocks outbound 5432): applies the idempotent seed to the **dev** branch
 * so the new real gallery image URLs heal the pre-9A placeholder rows.
 *
 * Safe to run any number of times: `seedOpenTrove` is idempotent and the
 * `listing_images` insert upserts URL/alt/position on conflict.
 *
 * Env: DATABASE_URL (dev branch) — read from the repo-root `.env.local`.
 *
 * Usage (from packages/db):
 *   tsx scripts/dev-reseed.mts
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

// Load the repo-root .env.local (packages/db tooling convention). The file
// overrides the shell environment — sandbox shells can carry unrelated
// DATABASE_URL values from other projects.
for (const file of ["../../../.env.local", "../../../.env"]) {
  if (existsSync(path.resolve(import.meta.dirname, file))) {
    const raw = readFileSync(path.resolve(import.meta.dirname, file), "utf8");
    for (const line of raw.split("\n")) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
      if (match) {
        process.env[match[1]] = match[2];
      }
    }
    break;
  }
}

import { drizzle as drizzleNeonHttp } from "drizzle-orm/neon-http";

const url = process.env.DATABASE_URL;
if (!url || process.env.NEON_BRANCH_ID !== "br-twilight-glitter-ber197v1") {
  throw new Error(
    "dev-reseed: DATABASE_URL must point at the dev branch (NEON_BRANCH_ID=br-twilight-glitter-ber197v1 in repo-root .env.local)",
  );
}

const { seedOpenTrove } = await import("../src/seed");
const db = drizzleNeonHttp({ connection: url, casing: "snake_case" });

console.log("[dev-reseed] running idempotent seed over neon-http (dev branch)…");
const result = await seedOpenTrove(db as Parameters<typeof seedOpenTrove>[0]);
console.log(
  "[dev-reseed] seed result:",
  Object.entries(result)
    .map(([key, value]) => `${key}=${value}`)
    .join(" "),
);

const { sql } = await import("drizzle-orm");
const images = await db.execute(sql`
  select
    count(*)::int as total,
    count(*) filter (where url like '%cdn.opentrove.dev%')::int as placeholder
  from listing_images
`);
const row = (images.rows[0] ?? {}) as Record<string, number>;
console.log(
  `[dev-reseed] listing_images: total=${row.total} placeholderRemaining=${row.placeholder}`,
);
console.log("[dev-reseed] DONE");
