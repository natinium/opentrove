/**
 * `GET /api/v1/health` — public service + database health probe.
 * Verifies connectivity (`checkDbHealth`), the Postgres version, and the
 * `pg_trgm` extension required by hybrid search.
 */
import { checkDbHealth, getDbPool } from "@opentrove/db";
import { sql } from "drizzle-orm";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "none" }, async () => {
  const db = await checkDbHealth();
  let version: string | null = null;
  let pgTrgm = false;
  if (db.status === "healthy") {
    const probe = await getDbPool().query<{ version: string; pg_trgm: boolean }>(
      "select version() as version, exists(select 1 from pg_extension where extname = 'pg_trgm') as pg_trgm",
    );
    version = probe.rows[0]?.version?.split(" ").slice(0, 2).join(" ") ?? null;
    pgTrgm = probe.rows[0]?.pg_trgm ?? false;
  }
  void sql;
  return ok({
    status: db.status === "healthy" && pgTrgm ? "ok" : db.status,
    api: "v1",
    version,
    pgTrgm,
    dbStatus: db.status,
    dbLatencyMs: db.latencyMs ?? null,
    timestamp: new Date().toISOString(),
  });
});
