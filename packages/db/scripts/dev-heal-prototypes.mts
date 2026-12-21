/**
 * One-off demo-data heal: restore the seeded prototype listings to their
 * canonical state on the dev branch. Moderation journeys (and live demo
 * usage) mutate prototype rows — AD-4777 is the demo's canonical flagged
 * scam example and the landing cites it, so it must stay `flagged`.
 *
 * Usage (from packages/db): pnpm exec tsx scripts/dev-heal-prototypes.mts
 */
import { existsSync, readFileSync } from "node:fs";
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

const before = await db.execute(sql`
  select public_id, status from listings
  where public_id in ('AD-4777', 'AD-4782')
`);
console.log("before:", before.rows);

await db.execute(sql`
  update listings
  set status = 'flagged',
      risk_score = 8,
      risk_reasons = '["scam_keyword:90% off","scam_keyword:wire transfer","scam_keyword:whatsapp only","price_anomaly:93% below category median"]'::jsonb,
      rejection_reason = null,
      updated_at = now()
  where public_id = 'AD-4777'
`);

await db.execute(sql`
  update listings
  set status = 'pending',
      rejection_reason = null,
      updated_at = now()
  where public_id = 'AD-4782'
`);

const after = await db.execute(sql`
  select public_id, status from listings
  where public_id in ('AD-4777', 'AD-4782')
`);
console.log("after:", after.rows);
console.log("healed");
