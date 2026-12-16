/**
 * @opentrove/db
 *
 * Phase 1 surface: health status vocabulary and the schema namespace
 * placeholder. Drizzle schemas, pg_trgm indexes, and Postgres full-text
 * search pipelines land in Phase 2 on top of Neon Postgres.
 */

/** Health statuses reported by the database layer. */
export const DB_HEALTH_STATUS = {
  healthy: "healthy",
  degraded: "degraded",
  offline: "offline",
} as const;

export type DbHealthStatus = (keyof typeof DB_HEALTH_STATUS)[];

/**
 * Reserved namespace for Drizzle table definitions.
 *
 * Phase 2 populates `tables` (users, listings, categories, conversations,
 * trust events, and friends) and `relations` while keeping the public import
 * surface of this package stable.
 */
export const dbSchema = {
  tables: {},
  relations: {},
} as const;

/** Placeholder for the future `checkDbHealth()` probe (Phase 2). */
export interface DbHealth {
  status: (typeof DB_HEALTH_STATUS)[keyof typeof DB_HEALTH_STATUS];
  latencyMs?: number;
  message?: string;
}
