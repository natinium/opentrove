/**
 * Neon PostgreSQL client for OpenTrove.
 *
 * - `pg.Pool` singleton (cached on `globalThis` in development so Next.js
 *   HMR never leaks connections).
 * `attachDatabasePool()` from `@vercel/functions` keeps the pool warm
 *   across Vercel Fluid Compute invocations; it is a safe no-op locally.
 * - `drizzle(pool, { schema })` powers full ACID transactions.
 * - Runtime uses the pooled `DATABASE_URL`; `drizzle-kit` migrations use
 *   `DATABASE_URL_UNPOOLED` (see `drizzle.config.ts`).
 */
import { attachDatabasePool } from "@vercel/functions";
import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { type OpenTroveSchema, schema } from "./schema/index";

/** Drizzle database with the full OpenTrove relational schema attached. */
export type OpenTroveDatabase = NodePgDatabase<OpenTroveSchema>;

export interface CreateDbPoolOptions {
  /** Max pooled clients. Defaults to 10. */
  max?: number;
  /** Idle client timeout in ms. Defaults to 20s. */
  idleTimeoutMillis?: number;
  /** Connection acquisition timeout in ms. Defaults to 10s. */
  connectionTimeoutMillis?: number;
}

/**
 * Creates a Postgres pool attached to the Vercel Fluid Compute runtime.
 * The attach call is wrapped so plain Node/Vitest environments never throw.
 */
export function createDbPool(connectionString: string, options: CreateDbPoolOptions = {}): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    max: options.max ?? 10,
    idleTimeoutMillis: options.idleTimeoutMillis ?? 20_000,
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 10_000,
  });
  try {
    // Re-uses the pool across warm Fluid Compute invocations.
    attachDatabasePool(pool);
  } catch {
    // Not running on a Vercel runtime (local dev, Vitest) — ignore.
  }
  return pool;
}

type OpenTroveGlobal = typeof globalThis & {
  __opentroveDb?: { pool: pg.Pool; db: OpenTroveDatabase };
};

const globalForDb = globalThis as OpenTroveGlobal;

/**
 * Returns the singleton `OpenTroveDatabase`, creating the pool on first
 * call. In development the pool is cached on `globalThis` so Next.js HMR
 * reloads never open a second pool.
 */
export function getDb(connectionString = process.env.DATABASE_URL): OpenTroveDatabase {
  if (!connectionString) {
    throw new Error(
      "OpenTrove: DATABASE_URL is not set. Copy .env.example to .env.local and run `neon env pull`.",
    );
  }
  if (!globalForDb.__opentroveDb) {
    const pool = createDbPool(connectionString);
    globalForDb.__opentroveDb = { pool, db: drizzle(pool, { schema }) };
  }
  return globalForDb.__opentroveDb.db;
}

/** Returns the singleton pool backing {@link getDb}. */
export function getDbPool(connectionString = process.env.DATABASE_URL): pg.Pool {
  if (!connectionString) {
    throw new Error("OpenTrove: DATABASE_URL is not set.");
  }
  if (!globalForDb.__opentroveDb) {
    getDb(connectionString);
  }
  const entry = globalForDb.__opentroveDb;
  if (!entry) {
    throw new Error("OpenTrove: failed to initialize the database pool.");
  }
  return entry.pool;
}

/**
 * Convenience `db` export. Lazily proxies to the singleton so importing
 * `@opentrove/db` without `DATABASE_URL` set never throws at module load.
 */
export const db: OpenTroveDatabase = new Proxy({} as OpenTroveDatabase, {
  get(_target, prop, _receiver) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const value = real[prop];
    return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(real) : value;
  },
});

/** Health statuses reported by {@link checkDbHealth}. */
export const DB_HEALTH_STATUS = {
  healthy: "healthy",
  degraded: "degraded",
  offline: "offline",
} as const;

export interface DbHealth {
  status: (typeof DB_HEALTH_STATUS)[keyof typeof DB_HEALTH_STATUS];
  latencyMs?: number;
  message?: string;
}

/** Lightweight `SELECT 1` probe used by health endpoints and uptime checks. */
export async function checkDbHealth(database?: OpenTroveDatabase): Promise<DbHealth> {
  const startedAt = Date.now();
  try {
    const target = database ?? getDb();
    await target.execute(sql`select 1`);
    return { status: DB_HEALTH_STATUS.healthy, latencyMs: Date.now() - startedAt };
  } catch (error) {
    return {
      status: DB_HEALTH_STATUS.offline,
      latencyMs: Date.now() - startedAt,
      message: error instanceof Error ? error.message : "Unknown database error",
    };
  }
}
