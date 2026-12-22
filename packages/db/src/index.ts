/**
 * @opentrove/db
 *
 * Neon PostgreSQL 18 layer for OpenTrove: Drizzle ORM schema (auth,
 * marketplace, messaging, ops), pooled `pg` client wired for Vercel Fluid
 * Compute, hybrid-search columns (tsvector + pg_trgm), and the
 * idempotent prototype seed.
 */
export {
  type CreateDbPoolOptions,
  checkDbHealth,
  createDbPool,
  DB_HEALTH_STATUS,
  type DbHealth,
  db,
  getDb,
  getDbPool,
  type OpenTroveDatabase,
  runMigrations,
} from "./client";

export * from "./schema/index";

export { nextPublicId, type SeedResult, seedOpenTrove, seedUuid } from "./seed";

// Test/dev helper: migrate + seed guard for integration suites.
export { ensureDatabaseReady } from "./test-setup";
