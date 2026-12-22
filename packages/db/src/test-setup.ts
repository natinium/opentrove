/**
 * Test-only helper: applies pending migrations and seeds the OpenTrove
 * dataset exactly once per process, guarded by a Postgres advisory lock so
 * parallel Vitest workers converge safely.
 *
 * The lock is transaction-scoped (`pg_try_advisory_xact_lock`) inside an
 * explicit transaction: it is always released on commit/rollback — even
 * if a worker crashes — and stays bound to a single backend behind the
 * Neon pooler's PgBouncer transaction mode.
 */
import { dirname, join } from "node:path";
import type { OpenTroveDatabase } from "./client";
import { getDb, getDbPool, runMigrations } from "./client";
import { seedOpenTrove } from "./seed";

const SETUP_LOCK_KEY = 918273645;

const SETUP_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 400;

let ready: Promise<void> | null = null;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function trySetupWithLock(client: {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>;
}): Promise<boolean> {
  const deadline = Date.now() + SETUP_TIMEOUT_MS;
  do {
    await client.query("begin");
    const result = await client.query("select pg_try_advisory_xact_lock($1) as ok", [
      SETUP_LOCK_KEY,
    ]);
    if (result.rows[0]?.ok === true) {
      try {
        const migrationsFolder = join(
          import.meta.dirname ? dirname(import.meta.dirname) : ".",
          "drizzle",
        );
        await runMigrations(getDb(), migrationsFolder);
        await seedOpenTrove(getDb());
        // Commit releases the transaction-scoped advisory lock.
        await client.query("commit");
        return true;
      } catch (error) {
        await client.query("rollback").catch(() => undefined);
        throw error;
      }
    }
    // Another worker holds the lock; retry until it finishes.
    await client.query("rollback").catch(() => undefined);
    await sleep(POLL_INTERVAL_MS);
  } while (Date.now() < deadline);
  // Setup is idempotent — proceed unlocked rather than failing the run.
  const migrationsFolder = join(
    import.meta.dirname ? dirname(import.meta.dirname) : ".",
    "drizzle",
  );
  await runMigrations(getDb(), migrationsFolder);
  await seedOpenTrove(getDb());
  return false;
}

async function runSetup(): Promise<void> {
  // Setup is idempotent (migrations + seed converge) and advisory-locked, so
  // retrying the whole flow is safe. Restricted networks (flaky 5432 / burst
  // WebSocket handshakes) make the first attempt transiently fail sometimes.
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const pool = getDbPool();
      const client = await pool.connect();
      try {
        await trySetupWithLock(client);
      } finally {
        client.release();
      }
      return;
    } catch (error) {
      lastError = error;
      await sleep(1_200 * (attempt + 1));
    }
  }
  throw lastError;
}

/**
 * Ensures the connected database (Neon `dev` branch in local runs) has all
 * migrations applied and the prototype dataset seeded. Safe to call from
 * every test file; skips entirely when `DATABASE_URL` is absent (CI).
 */
export async function ensureDatabaseReady(_db?: OpenTroveDatabase): Promise<void> {
  if (!process.env.DATABASE_URL) {
    throw new Error("ensureDatabaseReady() called without DATABASE_URL");
  }
  ready ??= runSetup();
  await ready;
}
