/**
 * `/api/cron/webhook-deliveries-cleanup`
 *
 * Retention cron: deletes `webhook_deliveries` rows older than 30 days.
 * Vercel Cron invokes GET; POST is supported for manual triggers. Both are
 * gated strictly by `Authorization: Bearer ${CRON_SECRET}` — 401 when the
 * header is missing or wrong. The route is registered in
 * `apps/web/vercel.json` (Vercel Hobby permits two daily cron slots).
 */
import { cleanupOldWebhookDeliveries } from "@opentrove/core";
import { getDb } from "@opentrove/db";
import { NextResponse } from "next/server";

const RETENTION_DAYS = 30;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  // Constant-time-ish comparison without leaking the expected value.
  if (header.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i += 1) {
    mismatch |= (header.charCodeAt(i) ?? 0) ^ expected.charCodeAt(i);
  }
  return mismatch === 0;
}

async function run(request: Request): Promise<NextResponse> {
  if (!authorized(request)) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED" } }, { status: 401 });
  }
  const { deleted } = await cleanupOldWebhookDeliveries(getDb(), RETENTION_DAYS);
  return NextResponse.json({ ok: true, deleted, retentionDays: RETENTION_DAYS });
}

export const GET = run;
export const POST = run;
