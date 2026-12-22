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
 *
 * Transport selection: some sandboxes and corporate networks intermittently
 * block outbound TCP 5432. Setting `OT_DB_DRIVER=neon-ws` switches the SAME
 * Postgres wire protocol to WebSocket over 443 via Neon's
 * `@neondatabase/serverless` driver (full transactions still work — it is a
 * protocol-level transport swap, not the stateless HTTP driver). The default
 * remains the plain `pg.Pool` used in production; both paths expose the
 * identical `pg.Pool`-shaped interface to callers.
 */

import { Pool as NeonWsPool, neonConfig } from "@neondatabase/serverless";
import { attachDatabasePool } from "@vercel/functions";
import { sql } from "drizzle-orm";
import { drizzle as drizzleNeonWs } from "drizzle-orm/neon-serverless";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { WebSocket as WsWebSocket } from "ws";
import { type OpenTroveSchema, schema } from "./schema/index";

const useNeonWs = (): boolean => process.env.OT_DB_DRIVER === "neon-ws";

const WS_DIAL_ATTEMPTS = 12;
const WS_DIAL_BACKOFF_MS = 250;
const WS_DIAL_BACKOFF_CAP_MS = 2_000;
const WS_HANDSHAKE_TIMEOUT_MS = 4_000;

/**
 * WebSocket that transparently retries a failed DIAL (before the first
 * successful open). Restricted networks intermittently drop the initial TCP
 * handshake to the Neon proxy; a fresh dial usually succeeds. Events are
 * forwarded from the live socket once opened, so consumers (Neon's socket
 * shim) see a standard WebSocket surface.
 */
class RetryingWebSocket extends EventTarget {
  private ws: WsWebSocket | null = null;
  private opened = false;
  private closed = false;
  private retrying = false;
  private attempt = 0;

  constructor(url: string | URL, protocols?: string | string[]) {
    super();
    const target = url.toString();
    const attemptOpen = (): void => {
      if (this.closed) return;
      this.retrying = false;
      this.attempt++;
      let sock: WsWebSocket;
      try {
        sock = new WsWebSocket(target, protocols, {
          handshakeTimeout: WS_HANDSHAKE_TIMEOUT_MS,
        });
      } catch {
        this.scheduleRetry();
        return;
      }
      sock.binaryType = "arraybuffer";
      sock.addEventListener("open", () => {
        if (this.closed) {
          sock.close();
          return;
        }
        this.opened = true;
        this.retrying = false;
        this.ws = sock;
        this.dispatchEvent(new Event("open"));
      });
      sock.addEventListener("error", () => {
        if (!this.opened) {
          this.scheduleRetry();
          return;
        }
        this.dispatchEvent(new Event("error"));
      });
      sock.addEventListener("message", (event) => {
        if (!this.opened) return;
        const data = (event as unknown as { data?: unknown }).data;
        // Node's EventTarget rejects `ws`'s own MessageEvent class — forward
        // a real DOM MessageEvent carrying the payload.
        this.dispatchEvent(new MessageEvent("message", { data }));
      });
      sock.addEventListener("close", () => {
        if (!this.opened) {
          this.scheduleRetry();
          return;
        }
        this.dispatchEvent(new Event("close"));
      });
    };
    this.dial = attemptOpen;
    this.dial();
  }

  private dial: () => void = () => undefined;

  private scheduleRetry(): void {
    if (this.closed || this.opened || this.retrying) return;
    if (this.attempt >= WS_DIAL_ATTEMPTS) {
      // Give up: surface as an error followed by close (Neon's shim treats
      // these as a failed connection).
      this.dispatchEvent(new Event("error"));
      this.dispatchEvent(new Event("close"));
      return;
    }
    this.retrying = true;
    setTimeout(
      () => this.dial(),
      Math.min(WS_DIAL_BACKOFF_MS * this.attempt, WS_DIAL_BACKOFF_CAP_MS),
    );
  }

  /** Browser-style shim; Neon's worker path only. */
  accept(): void {}

  send(data: unknown): void {
    this.ws?.send(data as never);
  }

  close(code?: number, reason?: string): void {
    this.closed = true;
    try {
      this.ws?.close(code, reason);
    } catch {
      // Already closed — nothing to do.
    }
  }

  get binaryType(): string {
    return this.ws?.binaryType ?? "arraybuffer";
  }

  set binaryType(value: string) {
    if (this.ws) this.ws.binaryType = value as never;
  }
}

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
  __opentroveDb?: { pool: pg.Pool; db: OpenTroveDatabase; driver: "pg" | "neon-ws" };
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
    if (useNeonWs()) {
      // Neon's serverless Pool speaks the raw Postgres wire protocol over
      // WebSocket, so it is a drop-in for `pg.Pool` here (connect/query/
      // end, drizzle sessions, transactions). Production keeps plain pg.
      // Node's undici WebSocket fails handshakes in bursts — Neon documents
      // the `ws` package as the reliable Node transport.
      neonConfig.webSocketConstructor = RetryingWebSocket as never;
      // Tests talk to the DIRECT endpoint (no PgBouncer in the middle):
      // transaction-mode pooling silently reaps idle backends, which leaves
      // dead pooled sockets for the next root-client query. Connection
      // churn is cheap for test workloads, and idle clients are reaped.
      const directUrl = connectionString.replace("-pooler.", ".");
      // (Cast: drizzle's `Pool` nominal type resolves through its own peer
      // copy of @neondatabase/serverless; the runtime contract is identical.)
      const neonPool = new NeonWsPool({
        connectionString: directUrl,
        max: 3,
        idleTimeoutMillis: 10_000,
      });
      const wsDrizzle = drizzleNeonWs as unknown as (
        client: unknown,
        config: { schema: OpenTroveSchema },
      ) => OpenTroveDatabase;
      globalForDb.__opentroveDb = {
        pool: neonPool as unknown as pg.Pool,
        driver: "neon-ws",
        db: wsDrizzle(neonPool, { schema }),
      };
    } else {
      const pool = createDbPool(connectionString);
      globalForDb.__opentroveDb = { pool, driver: "pg", db: drizzle(pool, { schema }) };
    }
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
 * Runs Drizzle migrations with the migrator matching the active transport
 * (node-postgres vs Neon WebSocket). Same SQL files either way.
 */
export async function runMigrations(
  database: OpenTroveDatabase,
  migrationsFolder: string,
): Promise<void> {
  if (useNeonWs()) {
    const { migrate } = await import("drizzle-orm/neon-serverless/migrator");
    await migrate(database as never, { migrationsFolder });
  } else {
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    await migrate(database, { migrationsFolder });
  }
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
