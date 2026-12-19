/**
 * Phase 8 production cutover: apply all Drizzle migrations and the
 * idempotent seed to the Neon `production` branch — over the Neon HTTP
 * driver (port 443) so the restricted harness works.
 *
 * Env (never printed): PROD_DATABASE_URL / PROD_DATABASE_URL_UNPOOLED
 *
 * Usage (from packages/db):
 *   tsx scripts/production-cutover.mts
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeonHttp } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

const { seedOpenTrove } = await import("../src/seed");

const url = process.env.PROD_DATABASE_URL ?? process.env.PROD_DATABASE_URL_UNPOOLED;
if (!url) {
  throw new Error("production cutover: PROD_DATABASE_URL is not set");
}

const migrationsFolder = path.resolve(import.meta.dirname, "../drizzle");
if (!existsSync(migrationsFolder)) {
  throw new Error(`production cutover: migrations folder missing at ${migrationsFolder}`);
}

const db = drizzleNeonHttp({ connection: url, casing: "snake_case" });

console.log("[cutover] applying Drizzle migrations (neon-http, port 443)…");
await migrate(db, { migrationsFolder });
console.log("[cutover] migrations applied");

console.log("[cutover] running idempotent seed…");
const result = await seedOpenTrove(db as Parameters<typeof seedOpenTrove>[0]);
console.log(
  "[cutover] seed result:",
  Object.entries(result)
    .map(([key, value]) => `${key}=${value}`)
    .join(" "),
);

const { sql } = await import("drizzle-orm");
const counts = await db.execute(sql`
  select
    (select count(*)::int from listings) as listings,
    (select count(*)::int from "user") as users,
    (select count(*)::int from categories) as categories,
    (select count(*)::int from locations) as locations,
    (select count(*)::int from announcements) as announcements
`);
const row = (counts.rows[0] ?? {}) as Record<string, number>;
console.log(
  `[cutover] production state: listings=${row.listings} users=${row.users} categories=${row.categories} locations=${row.locations} announcements=${row.announcements}`,
);
console.log("[cutover] DONE");
