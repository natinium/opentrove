/**
 * `GET /api/v1/currencies` — supported currencies with live deterministic
 * USD conversion rates powering the storefront converter.
 */

import { ok } from "@/lib/api/response";
import { apiRoute } from "@/lib/api/route";

export const dynamic = "force-dynamic";

export const GET = apiRoute({ auth: "none" }, async (ctx) => {
  const rates = ctx.opentrove.services.currency.rates;
  return ok(
    {
      base: "USD" as const,
      rates,
      supported: Object.keys(rates),
    },
    { total: Object.keys(rates).length },
  );
});
