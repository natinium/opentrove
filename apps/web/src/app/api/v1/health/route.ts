/**
 * `GET /api/v1/health` — public service + database health probe.
 */
import { checkDbHealth } from "@opentrove/db";
import { NextResponse } from "next/server";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "none" }, async () => {
  const db = await checkDbHealth();
  return ok({
    status: "ok",
    service: "opentrove-web",
    api: "v1",
    database: { status: db.status, latencyMs: db.latencyMs ?? null },
    timestamp: new Date().toISOString(),
  });
});

export function OPTIONS(): NextResponse {
  return NextResponse.json({}, { status: 204 });
}
