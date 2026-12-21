/**
 * One-off: inspect the dev branch listing volume (no secrets printed).
 * Usage: pnpm exec tsx scripts/dev-inspect-listings.mts (from packages/db)
 */
import { readFileSync } from "node:fs";
import { existsSync } from "node:fs";
import path from "node:path";

for (const file of ["../../../.env.local", "../../../.env"]) {
  if (existsSync(path.resolve(import.meta.dirname, file))) {
    const raw = readFileSync(path.resolve(import.meta.dirname, file), "utf8");
    for (const line of raw.split("\n")) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
      if (match) process.env[match[1]] = match[2];
    }
    break;
  }
}

import { drizzle as drizzleNeonHttp } from "drizzle-orm/neon-http";
const { sql } = await import("drizzle-orm");

const db = drizzleNeonHttp({ connection: process.env.DATABASE_URL, casing: "snake_case" });

const result = await db.execute(sql`
  select
    count(*)::int as total,
    count(*) filter (where status = 'approved')::int as approved,
    count(*) filter (where created_at > now() - interval '3 days')::int as last_3_days,
    min(public_id) as min_pid,
    max(public_id) as max_pid,
    max(created_at) as newest
  from listings
`);
console.log(result.rows[0]);

const recent = await db.execute(sql`
  select public_id, status, created_at, left(title, 40) as title
  from listings order by created_at desc limit 8
`);
for (const row of recent.rows) console.log(row);
