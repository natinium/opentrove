/**
 * Listings service: runs the plugin pipeline around every create —
 * attribute validation, `beforeListingCreate` hooks (trust engine
 * scoring + routing), insert with merged patches, images, then
 * `afterListingCreate` hooks (boost ledgers, webhooks).
 */

import type { OpenTroveDatabase } from "@opentrove/db";
import {
  categories,
  type Listing,
  listingImages,
  listings,
  platformSettings,
  user,
} from "@opentrove/db";
import { eq } from "drizzle-orm";
import { OpenTroveError } from "../errors";
import type {
  HookRunners,
  ListingHookMutation,
  PlatformSettingsContext,
  SellerContext,
} from "../plugins/types";
import { buildCategoryAttributeSchema, validateListingAttributes } from "../validators/attributes";

export interface CreateListingImageInput {
  url: string;
  storageKey?: string;
  altText?: string;
  position?: number;
}

export interface CreateListingInput {
  title: string;
  description: string;
  priceCents: number | null;
  categoryId: string;
  locationId?: string | null;
  condition: Listing["condition"];
  currency?: string;
  priceSuffix?: string;
  isNegotiable?: boolean;
  attributes?: Record<string, unknown>;
  publicId?: string;
  slug?: string;
  images?: CreateListingImageInput[];
}

/** Result of the full create pipeline. */
export interface CreateListingResult {
  listing: Listing;
  /** Mutations applied by plugins, in registration order. */
  patches: ListingHookMutation["patch"][];
  hooksRun: string[];
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 160);
}

function nextPublicId(): string {
  return `AD-${String(10000 + Math.floor(Math.random() * 90000))}`;
}

async function loadSeller(db: OpenTroveDatabase, sellerId: string): Promise<SellerContext | null> {
  const [row] = await db
    .select({
      id: user.id,
      handle: user.handle,
      name: user.name,
      kycStatus: user.kycStatus,
      trustScore: user.trustScore,
      banned: user.banned,
      role: user.role,
    })
    .from(user)
    .where(eq(user.id, sellerId))
    .limit(1);
  return row ?? null;
}

async function loadSettings(db: OpenTroveDatabase): Promise<PlatformSettingsContext | null> {
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, "singleton"))
    .limit(1);
  if (!row) {
    return null;
  }
  return {
    moderationMode: row.moderationMode,
    autoApproveVerified: row.autoApproveVerified,
    priceAnomalyGuard: row.priceAnomalyGuard,
    requirePhoneVerify: row.requirePhoneVerify,
    maxImagesPerListing: row.maxImagesPerListing,
    listingExpiryDays: row.listingExpiryDays,
    defaultCurrency: row.defaultCurrency,
    supportedCurrencies: row.supportedCurrencies,
  };
}

/** Creates a listing through the full plugin pipeline. */
export async function createListing(
  db: OpenTroveDatabase,
  hooks: HookRunners,
  input: CreateListingInput,
  sellerId: string,
): Promise<CreateListingResult> {
  if (input.title.trim().length < 6) {
    throw OpenTroveError.validation("Listing title must be at least 6 characters");
  }
  if (input.description.trim().length < 20) {
    throw OpenTroveError.validation("Listing description must be at least 20 characters");
  }

  const seller = await loadSeller(db, sellerId);
  if (!seller) {
    throw OpenTroveError.notFound(`Seller ${sellerId} not found`);
  }
  if (seller.banned) {
    throw OpenTroveError.forbidden("Banned sellers cannot create listings");
  }

  const [category] = await db
    .select()
    .from(categories)
    .where(eq(categories.id, input.categoryId))
    .limit(1);
  if (!category) {
    throw OpenTroveError.notFound(`Category ${input.categoryId} not found`);
  }

  const settings = await loadSettings(db);

  // Dynamic category attribute validation (Zod v4 compiled from JSONB).
  const attributeSchema = buildCategoryAttributeSchema(category.attributeSchema);
  const attributeResult = validateListingAttributes(attributeSchema, input.attributes ?? {});
  if (!attributeResult.ok) {
    throw OpenTroveError.validation("Listing attributes failed category validation", {
      issues: attributeResult.issues,
    });
  }

  const hookContext = {
    db,
    input: {
      title: input.title,
      description: input.description,
      priceCents: input.priceCents,
      currency: input.currency ?? settings?.defaultCurrency ?? "USD",
      categoryId: input.categoryId,
      locationId: input.locationId ?? null,
      condition: input.condition,
      isNegotiable: input.isNegotiable ?? true,
      priceSuffix: input.priceSuffix ?? "",
      attributes: attributeResult.data,
    },
    seller,
    category: {
      id: category.id,
      slug: category.slug,
      name: category.name,
      featuredFeeCents: category.featuredFeeCents,
      attributeSchema: category.attributeSchema,
    },
    settings,
  };

  // Run `beforeListingCreate` hooks in registration order; merge patches
  // sequentially (later plugins may refine earlier decisions) and honor
  // the first reject.
  const mutations = await hooks.beforeListingCreate(hookContext);
  const patches: ListingHookMutation["patch"][] = [];
  for (const mutation of mutations) {
    if (mutation?.reject) {
      throw new OpenTroveError(mutation.reject.code, mutation.reject.message);
    }
    if (mutation?.patch) {
      patches.push(mutation.patch);
    }
  }

  const mergedPatch: ListingHookMutation["patch"] = {};
  for (const patch of patches) {
    Object.assign(mergedPatch, patch);
  }

  const now = new Date();
  const expiryDays = settings?.listingExpiryDays ?? 30;
  const publicId = input.publicId ?? nextPublicId();
  const slug =
    input.slug ??
    `${slugify(input.title) || "listing"}-${publicId.toLowerCase().replace("ad-", "")}`;

  const status = mergedPatch.status ?? "pending";
  const publishedAt = status === "approved" ? now : null;

  const [listing] = await db
    .insert(listings)
    .values({
      publicId,
      slug,
      userId: sellerId,
      categoryId: input.categoryId,
      locationId: input.locationId ?? null,
      title: input.title,
      description: input.description,
      priceCents: input.priceCents,
      currency: hookContext.input.currency,
      priceSuffix: hookContext.input.priceSuffix ?? "",
      isNegotiable: hookContext.input.isNegotiable ?? true,
      condition: input.condition,
      status,
      // New listings start the SLA clock at creation.
      statusChangedAt: now,
      featured: mergedPatch.featured ?? false,
      featuredTier: mergedPatch.featuredTier ?? "standard",
      featuredUntil: mergedPatch.featuredUntil ?? null,
      riskScore: mergedPatch.riskScore ?? 95,
      riskReasons: mergedPatch.riskReasons ?? [],
      similarityFlag: mergedPatch.similarityFlag ?? false,
      attributes: attributeResult.data,
      rejectionReason: mergedPatch.rejectionReason ?? null,
      expiresAt: mergedPatch.expiresAt ?? new Date(now.getTime() + expiryDays * 86_400_000),
      publishedAt,
    })
    .returning();
  if (!listing) {
    throw new Error("Failed to insert listing");
  }

  const maxImages = settings?.maxImagesPerListing ?? 6;
  if (input.images && input.images.length > 0) {
    if (input.images.length > maxImages) {
      throw OpenTroveError.validation(`A listing allows at most ${maxImages} images`);
    }
    await db.insert(listingImages).values(
      input.images.map((image, index) => ({
        listingId: listing.id,
        url: image.url,
        storageKey: image.storageKey ?? image.url,
        position: image.position ?? index,
        altText: image.altText ?? listing.title,
      })),
    );
  }

  await hooks.afterListingCreate({
    db,
    listing,
    seller,
    category: hookContext.category,
    settings,
    hooks,
  });

  return {
    listing,
    patches,
    hooksRun: [...(mutations.length > 0 ? ["beforeListingCreate"] : []), "afterListingCreate"],
  };
}
