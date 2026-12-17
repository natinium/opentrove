/**
 * `GET /api/v1/locations` — active marketplace locations (public).
 */
import { getDb, locations } from "@opentrove/db";
import { asc, eq } from "drizzle-orm";
import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "none" }, async () => {
  const rows = await getDb()
    .select()
    .from(locations)
    .where(eq(locations.isActive, true))
    .orderBy(asc(locations.name));
  return ok(rows, { total: rows.length });
});
