/**
 * The Featured Boosts plugin.
 *
 * Validates `standard | featured | spotlight` packages, computes the fee
 * from the category `featuredFeeCents` (or a package override), records
 * billing ledger rows inside a single ACID transaction, and exposes
 * `GET /packages` plus `POST /boost` plugin endpoints.
 */

import { categories, type Listing, listings, platformSettings, transactions } from "@opentrove/db";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { OpenTroveError } from "../errors";
import type { OpenTrovePlugin, PluginEndpointContext } from "./types";

export const FEATURED_BOOSTS_PLUGIN_ID = "opentrove-featured-boosts" as const;

export interface FeaturedBoostPackage {
  tier: "standard" | "featured" | "spotlight";
  label: string;
  /** Fee override in cents; defaults to the category `featuredFeeCents`. */
  amountCents?: number;
  /** Boost window in days from payment. */
  durationDays: number;
  perks: string[];
}

export const FeaturedBoostsOptionsSchema = z.object({
  packages: z
    .array(
      z.object({
        tier: z.enum(["standard", "featured", "spotlight"]),
        label: z.string().min(1),
        amountCents: z.number().int().nonnegative().optional(),
        durationDays: z.number().int().positive(),
        perks: z.array(z.string()),
      }),
    )
    .default([]),
});

export type FeaturedBoostsOptions = z.infer<typeof FeaturedBoostsOptionsSchema>;

/** Default packages when none are provided. */
export const DEFAULT_BOOST_PACKAGES: FeaturedBoostPackage[] = [
  {
    tier: "standard",
    label: "Standard",
    durationDays: 30,
    perks: ["Regular feed placement", "Search eligible"],
  },
  {
    tier: "featured",
    label: "Featured",
    durationDays: 14,
    perks: ["Featured badge", "Top-of-feed placement", "Category page highlight"],
  },
  {
    tier: "spotlight",
    label: "Spotlight",
    durationDays: 7,
    perks: [
      "Spotlight banner",
      "Home page carousel",
      "Top-of-feed placement",
      "Weekly digest mention",
    ],
  },
];

const BoostInputSchema = z.object({
  listingId: z.uuid(),
  tier: z.enum(["standard", "featured", "spotlight"]),
});

/** Resolves the fee for a boost: package override, else category fee. */
export function resolveBoostFeeCents(
  pkg: FeaturedBoostPackage | undefined,
  categoryFeaturedFeeCents: number | null,
  tier: FeaturedBoostPackage["tier"],
): number {
  if (tier === "standard") {
    return 0;
  }
  if (pkg?.amountCents !== undefined) {
    return pkg.amountCents;
  }
  if (categoryFeaturedFeeCents !== null) {
    return categoryFeaturedFeeCents;
  }
  return 900;
}

/**
 * Applies a boost upgrade atomically: updates the listing and inserts the
 * ledger row in one ACID transaction, then fires `onBoostPaid` hooks.
 */
export async function applyBoostUpgrade(
  ctx: PluginEndpointContext,
  input: { listingId: string; tier: FeaturedBoostPackage["tier"] },
  packages: FeaturedBoostPackage[],
): Promise<{ listing: Listing; feeCents: number }> {
  const pkg = packages.find((p) => p.tier === input.tier);
  if (!pkg) {
    throw OpenTroveError.validation(`Unknown boost tier "${input.tier}"`);
  }
  if (input.tier === "standard") {
    throw OpenTroveError.validation("Cannot boost to the standard (free) tier");
  }

  const {
    listing: updated,
    feeCents,
    publicId,
  } = await ctx.db.transaction(async (tx) => {
    const [listing] = await tx
      .select()
      .from(listings)
      .where(eq(listings.id, input.listingId))
      .limit(1);
    if (!listing) {
      throw OpenTroveError.notFound(`Listing ${input.listingId} not found`);
    }
    if (listing.status !== "approved") {
      throw OpenTroveError.validation("Only approved listings can be boosted");
    }

    // Fee resolution: package override, else the category's featured fee.
    const [category] = await tx
      .select({ featuredFeeCents: categories.featuredFeeCents })
      .from(categories)
      .where(eq(categories.id, listing.categoryId))
      .limit(1);
    const feeCents = resolveBoostFeeCents(pkg, category?.featuredFeeCents ?? null, input.tier);
    const featuredUntil = new Date(Date.now() + pkg.durationDays * 24 * 60 * 60 * 1000);

    const [row] = await tx
      .update(listings)
      .set({
        featured: true,
        featuredTier: input.tier,
        featuredUntil,
        updatedAt: new Date(),
      })
      .where(eq(listings.id, listing.id))
      .returning();
    if (!row) {
      throw new Error("Failed to update listing during boost");
    }

    const publicId = `TX-${String(10000 + Math.floor(Math.random() * 90000))}`;
    await tx.insert(transactions).values({
      publicId,
      listingId: listing.id,
      userId: listing.userId,
      tier: input.tier,
      amountCents: feeCents,
      currency: "USD",
      status: "paid",
    });

    return { listing: row, feeCents, publicId };
  });

  // Announce the paid boost to other plugins (e.g. webhooks).
  const [txRow] = await ctx.db
    .select()
    .from(transactions)
    .where(eq(transactions.publicId, publicId))
    .limit(1);
  if (txRow) {
    await ctx.hooks.onBoostPaid({
      db: ctx.db,
      listing: updated,
      transaction: txRow,
      tier: input.tier,
    });
  }

  return { listing: updated, feeCents };
}

/** Factory: `featuredBoostsPlugin({ packages })`. */
export function featuredBoostsPlugin(
  rawOptions: Partial<FeaturedBoostsOptions> = {},
): OpenTrovePlugin<FeaturedBoostsOptions> {
  const parsed = FeaturedBoostsOptionsSchema.safeParse(rawOptions);
  if (!parsed.success) {
    throw OpenTroveError.validation("Invalid featured boosts options", parsed.error.issues);
  }
  const options = parsed.data;
  const packages = options.packages.length > 0 ? options.packages : DEFAULT_BOOST_PACKAGES;

  return {
    id: FEATURED_BOOSTS_PLUGIN_ID,
    name: "OpenTrove Featured Boosts",
    version: "0.2.0",
    optionsSchema: FeaturedBoostsOptionsSchema,
    hooks: {
      // Record ledger rows for listings born featured (e.g. seeded or
      // plugin-patched during beforeListingCreate).
      async afterListingCreate(ctx) {
        if (!ctx.listing.featured || ctx.listing.featuredTier === "standard") {
          return;
        }
        const pkg = packages.find((p) => p.tier === ctx.listing.featuredTier);
        const feeCents = resolveBoostFeeCents(
          pkg,
          ctx.category?.featuredFeeCents ?? null,
          ctx.listing.featuredTier,
        );
        if (feeCents <= 0) {
          return;
        }
        const publicId = `TX-${String(10000 + Math.floor(Math.random() * 90000))}`;
        await ctx.db.insert(transactions).values({
          publicId,
          listingId: ctx.listing.id,
          userId: ctx.listing.userId,
          tier: ctx.listing.featuredTier,
          amountCents: feeCents,
          currency: "USD",
          status: "paid",
        });
        const [txRow] = await ctx.db
          .select()
          .from(transactions)
          .where(eq(transactions.publicId, publicId))
          .limit(1);
        if (txRow) {
          await ctx.hooks.onBoostPaid({
            db: ctx.db,
            listing: ctx.listing,
            transaction: txRow,
            tier: ctx.listing.featuredTier,
          });
        }
      },
    },
    endpoints: {
      "/packages": {
        method: "GET",
        path: "/packages",
        summary: "List available featured boost packages and fees.",
        adminOnly: false,
        async handler(ctx) {
          const [settings] = await ctx.db
            .select()
            .from(platformSettings)
            .where(eq(platformSettings.id, "singleton"))
            .limit(1);
          return {
            status: 200,
            json: {
              packages: packages.map((p) => ({
                tier: p.tier,
                label: p.label,
                amountCents: p.amountCents ?? null,
                durationDays: p.durationDays,
                perks: p.perks,
              })),
              defaultCurrency: settings?.defaultCurrency ?? "USD",
              note: "Null amountCents resolve per-category at checkout.",
            },
          };
        },
      },
      "/boost": {
        method: "POST",
        path: "/boost",
        summary: "Upgrade a listing to a paid boost tier.",
        adminOnly: false,
        async handler(ctx) {
          const parsedInput = BoostInputSchema.safeParse(ctx.body);
          if (!parsedInput.success) {
            throw OpenTroveError.validation("Invalid boost payload", parsedInput.error.issues);
          }
          const result = await applyBoostUpgrade(ctx, parsedInput.data, packages);
          return {
            status: 200,
            json: {
              listingId: result.listing.id,
              publicId: result.listing.publicId,
              tier: result.listing.featuredTier,
              featuredUntil: result.listing.featuredUntil?.toISOString() ?? null,
              feeCents: result.feeCents,
            },
          };
        },
      },
      "/ledger": {
        method: "GET",
        path: "/ledger",
        summary: "List the recent boost ledger entries (admin).",
        adminOnly: true,
        async handler(ctx) {
          const rows = await ctx.db
            .select()
            .from(transactions)
            .orderBy(desc(transactions.createdAt))
            .limit(25);
          return { status: 200, json: { entries: rows } };
        },
      },
    },
  };
}
