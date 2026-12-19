/**
 * The OpenTrove Trust Engine plugin.
 *
 * Runs on every `beforeListingCreate` and computes a deterministic
 * 0–100 `riskScore` from four Postgres-backed signals:
 *   1. Category median-price anomaly (`percentile_cont`) — flags listings
 *      priced `anomalyDropPercent`% or more below the category median.
 *   2. Scam keyword scan over title + description.
 *   3. `pg_trgm` title similarity against active listings (duplicate spam).
 *   4. Seller KYC state + platform moderation mode routing.
 *
 * Routing: score < 50 → `flagged`; similarity hit or unverified seller in
 * `risk_gated` mode → `pending`; verified seller + clean score under
 * `autoApproveVerified` → `approved`; everything else stays `pending`.
 */

import type { OpenTroveDatabase } from "@opentrove/db";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { OpenTroveError } from "../errors";
import type { ListingHookContext, ListingHookMutation, OpenTrovePlugin } from "./types";

export const TRUST_ENGINE_PLUGIN_ID = "opentrove-trust-engine" as const;

export const DEFAULT_SCAM_KEYWORDS = [
  "wire only",
  "wire transfer",
  "off-platform",
  "90% off",
  "western union",
  "whatsapp only",
] as const;

export const TrustEngineOptionsSchema = z.object({
  /** Flag listings priced this percent (or more) below the category median. */
  anomalyDropPercent: z.number().min(1).max(100).default(65),
  /** `pg_trgm` similarity threshold for duplicate-title detection. */
  duplicateSimilarity: z.number().min(0).max(1).default(0.75),
  /** High-risk phrases scanned over title + description (case-insensitive). */
  scamKeywords: z.array(z.string()).default([...DEFAULT_SCAM_KEYWORDS]),
});

export type TrustEngineOptions = z.infer<typeof TrustEngineOptionsSchema>;

interface Scoring {
  score: number;
  reasons: string[];
  similarityFlag: boolean;
}

/** Weights applied against the starting score of 100. */
const WEIGHTS = {
  scamKeyword: 35,
  scamKeywordCap: 70,
  discountSignal: 20,
  priceAnomaly: 40,
  duplicateTitle: 25,
  unverifiedSeller: 10,
} as const;

/** Aggressive "N% off" discount signals (N >= 50). */
const DISCOUNT_PATTERN = /(\d{2,3})\s*%\s*off/i;

export interface TrustEngineAssessment extends Scoring {
  categoryMedianCents: number | null;
  categorySampleSize: number;
  matchedKeywords: string[];
  similarTo: { publicId: string; similarity: number } | null;
}

export async function assessListingRisk(
  db: OpenTroveDatabase,
  input: { title: string; description: string; priceCents: number | null; categoryId: string },
  seller: { kycStatus: string; banned: boolean } | null,
  options: TrustEngineOptions,
  priceAnomalyGuardEnabled: boolean,
): Promise<TrustEngineAssessment> {
  let score = 100;
  const reasons: string[] = [];
  let similarityFlag = false;
  const haystack = `${input.title}\n${input.description}`.toLowerCase();
  const matchedKeywords: string[] = [];

  // 1. Scam keywords.
  let keywordPenalty = 0;
  for (const keyword of options.scamKeywords) {
    if (haystack.includes(keyword.toLowerCase())) {
      matchedKeywords.push(keyword);
      keywordPenalty += WEIGHTS.scamKeyword;
      reasons.push(`scam_keyword:${keyword}`);
    }
  }
  keywordPenalty = Math.min(keywordPenalty, WEIGHTS.scamKeywordCap);
  score -= keywordPenalty;

  // 2. Aggressive discount signals (beyond the literal keywords).
  const discountMatch =
    DISCOUNT_PATTERN.exec(input.title) ?? DISCOUNT_PATTERN.exec(input.description);
  if (discountMatch && Number(discountMatch[1]) >= 50) {
    score -= WEIGHTS.discountSignal;
    reasons.push(`aggressive_discount:${discountMatch[1]}% off`);
  }

  // 3. Category median-price anomaly.
  let categoryMedianCents: number | null = null;
  let categorySampleSize = 0;
  if (priceAnomalyGuardEnabled && input.priceCents !== null && input.priceCents > 0) {
    const medianResult = await db.execute<{ median: string | number | null; n: number }>(sql`
      select percentile_cont(0.5) within group (order by price_cents) as median,
             count(*)::int as n
      from listings
      where category_id = ${input.categoryId}
        and status = 'approved'
        and price_cents is not null
    `);
    const row = medianResult.rows[0];
    categorySampleSize = Number(row?.n ?? 0);
    const median = row?.median === null ? null : Number(row?.median ?? 0);
    categoryMedianCents = median;
    if (median && median > 0 && categorySampleSize >= 3) {
      const dropPercent = (1 - input.priceCents / median) * 100;
      if (dropPercent >= options.anomalyDropPercent) {
        score -= WEIGHTS.priceAnomaly;
        reasons.push(
          `price_anomaly:${Math.round(dropPercent)}% below category median (${categorySampleSize} comparables)`,
        );
      }
    }
  }

  // 4. pg_trgm duplicate-title similarity against active listings.
  let similarTo: { publicId: string; similarity: number } | null = null;
  const similarityResult = await db.execute<{ public_id: string; sim: string }>(sql`
    select public_id, similarity(title, ${input.title}) as sim
    from listings
    where status in ('approved', 'pending')
    order by sim desc
    limit 1
  `);
  const topMatch = similarityResult.rows[0];
  if (topMatch && Number(topMatch.sim) > options.duplicateSimilarity) {
    similarityFlag = true;
    similarTo = { publicId: topMatch.public_id, similarity: Number(topMatch.sim) };
    score -= WEIGHTS.duplicateTitle;
    reasons.push(
      `duplicate_title:${Math.round(Number(topMatch.sim) * 100)}% similar to ${topMatch.public_id}`,
    );
  }

  // 5. Unverified seller context.
  if (seller && seller.kycStatus !== "verified") {
    score -= WEIGHTS.unverifiedSeller;
    reasons.push(`seller_not_verified:kyc_${seller.kycStatus}`);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  return {
    score,
    reasons,
    similarityFlag,
    categoryMedianCents,
    categorySampleSize,
    matchedKeywords,
    similarTo,
  };
}

/** Deterministic routing: risk score + seller KYC + platform settings. */
export function routeListingStatus(
  assessment: Scoring,
  seller: { kycStatus: string; banned: boolean } | null,
  settings: { moderationMode: string; autoApproveVerified: boolean },
): ListingHookMutation["patch"] {
  if (seller?.banned) {
    return { status: "rejected", rejectionReason: "Seller account is banned." };
  }
  if (assessment.score < 50) {
    return { status: "flagged" };
  }
  if (assessment.similarityFlag) {
    return { status: "pending" };
  }
  if (seller && seller.kycStatus !== "verified" && settings.moderationMode === "risk_gated") {
    return { status: "pending" };
  }
  if (settings.moderationMode === "manual_review") {
    return { status: "pending" };
  }
  if (
    (settings.autoApproveVerified || settings.moderationMode === "auto_approve") &&
    seller?.kycStatus === "verified"
  ) {
    return { status: "approved" };
  }
  return { status: "pending" };
}

/** Factory: `trustEnginePlugin({ anomalyDropPercent: 65, ... })`. */
export function trustEnginePlugin(
  rawOptions: Partial<TrustEngineOptions> = {},
): OpenTrovePlugin<TrustEngineOptions> {
  const parsed = TrustEngineOptionsSchema.safeParse(rawOptions);
  if (!parsed.success) {
    throw OpenTroveError.validation("Invalid trust engine options", parsed.error.issues);
  }
  const options = parsed.data;

  return {
    id: TRUST_ENGINE_PLUGIN_ID,
    name: "OpenTrove Trust Engine",
    version: "0.2.0",
    optionsSchema: TrustEngineOptionsSchema,
    hooks: {
      async beforeListingCreate(ctx: ListingHookContext): Promise<ListingHookMutation | undefined> {
        if (ctx.seller?.banned) {
          return {
            reject: { code: "FORBIDDEN", message: "Banned sellers cannot create listings." },
          };
        }

        const assessment = await assessListingRisk(
          ctx.db,
          {
            title: ctx.input.title,
            description: ctx.input.description,
            priceCents: ctx.input.priceCents,
            categoryId: ctx.input.categoryId,
          },
          ctx.seller,
          options,
          ctx.settings?.priceAnomalyGuard ?? true,
        );

        const patch = routeListingStatus(assessment, ctx.seller, {
          moderationMode: ctx.settings?.moderationMode ?? "risk_gated",
          autoApproveVerified: ctx.settings?.autoApproveVerified ?? true,
        });

        return {
          patch: {
            ...patch,
            riskScore: assessment.score,
            riskReasons: assessment.reasons,
            similarityFlag: assessment.similarityFlag,
          },
        };
      },
    },
    endpoints: {
      "/score": {
        method: "GET",
        path: "/score",
        summary: "Explain the trust engine scoring weights and thresholds.",
        adminOnly: false,
        async handler() {
          return {
            status: 200,
            json: {
              plugin: TRUST_ENGINE_PLUGIN_ID,
              weights: WEIGHTS,
              options: {
                anomalyDropPercent: options.anomalyDropPercent,
                duplicateSimilarity: options.duplicateSimilarity,
                scamKeywords: options.scamKeywords,
              },
              routing: "score<50→flagged, similarity>0.75→pending, verified+clean→approved",
            },
          };
        },
      },
    },
  };
}
