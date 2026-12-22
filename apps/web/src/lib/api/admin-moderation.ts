/**
 * Shared decision engine for the admin moderation plane. Both
 * `POST /api/v1/admin/moderation/[id]/decide` and
 * `POST /api/v1/admin/moderation/bulk` route through `applyAdminDecision`
 * so single and batch decisions behave identically:
 *
 * - `approve|reject|flag|pause` delegate to the core `decideModeration`
 *   service (plugin hooks + its own audit row) — identical to calling
 *   `opentrove.services.moderation.decide` when handed the root db client.
 * - `feature` marks the listing featured for 7 days (approving it first if
 *   still pending), writes an audit row, and fans out the
 *   `afterModerationDecision` hooks. The hook context can only describe
 *   the four core actions, so featuring reports itself as an approval.
 * - `delete` removes the listing and writes an audit row.
 *
 * The `db` argument may be a transaction client, which is how the bulk
 * endpoint keeps every decision inside a single ACID transaction. Note
 * that `requireListing` resolves against the root client (a plain read);
 * each decision re-validates existence inside the given `db`.
 */

import type { PlatformSettingsContext } from "@opentrove/core";
import { decideModeration, type HookRunners, OpenTroveError } from "@opentrove/core";
import {
  type Listing,
  listings,
  type OpenTroveDatabase,
  platformSettings,
  user,
} from "@opentrove/db";
import { eq } from "drizzle-orm";
import { writeAudit } from "@/lib/api/admin-audit";
import { requireListing } from "@/lib/api/listings";

/** All moderation-plane actions (core service actions plus admin extras). */
export type AdminDecisionAction =
  "approve" | "reject" | "flag" | "pause" | "feature" | "unfeature" | "delete";

/** One decision request, shared by the single and batch endpoints. */
export interface AdminDecisionInput {
  /** Listing uuid, `AD-xxxxx` public id, or slug. */
  listingId: string;
  action: AdminDecisionAction;
  note?: string;
  /** Featured tier for `action: "feature"` (defaults to `featured`). */
  tier?: "featured" | "spotlight";
}

/** Per-decision outcome reported by the batch endpoint. */
export interface AdminDecisionOutcome {
  listingId: string;
  action: string;
  ok: boolean;
  error?: string;
}

/** Featured window applied by `action: "feature"`. */
const FEATURE_WINDOW_MS = 7 * 86_400_000;
async function loadSettingsContext(db: OpenTroveDatabase): Promise<PlatformSettingsContext | null> {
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

/**
 * Applies one moderation decision. Throws `OpenTroveError` on failure (the
 * apiRoute wrapper maps it onto the error envelope); returns the resulting
 * listing row (the removed row for `delete`).
 */
export async function applyAdminDecision(
  db: OpenTroveDatabase,
  hooks: HookRunners,
  actor: { userId: string; handle: string },
  input: AdminDecisionInput,
): Promise<Listing> {
  const listing = await requireListing(input.listingId);

  if (input.action !== "feature" && input.action !== "unfeature" && input.action !== "delete") {
    const result = await decideModeration(db, hooks, {
      listingId: listing.id,
      action: input.action,
      moderatorId: actor.userId,
      note: input.note,
    });
    return result.listing;
  }

  if (input.action === "delete") {
    const [deleted] = await db.delete(listings).where(eq(listings.id, listing.id)).returning();
    if (!deleted) {
      throw OpenTroveError.notFound(`Listing ${listing.publicId} not found`);
    }
    await writeAudit(db, {
      stream: "moderation",
      actorId: actor.userId,
      actorLabel: actor.handle,
      action: "listing.deleted",
      summary: `Listing ${listing.publicId} deleted by moderation${input.note ? `: ${input.note}` : ""}`,
      targetType: "listing",
      targetId: listing.publicId,
      metadata: { from: listing.status },
    });
    return deleted;
  }

  if (input.action === "unfeature") {
    // Remove any boost/spotlight placement (audited; organic listings stay).
    const [updated] = await db
      .update(listings)
      .set({
        featured: false,
        featuredTier: "standard",
        featuredUntil: null,
        updatedAt: new Date(),
      })
      .where(eq(listings.id, listing.id))
      .returning();
    if (!updated) {
      throw OpenTroveError.notFound(`Listing ${listing.publicId} not found`);
    }
    await writeAudit(db, {
      stream: "moderation",
      actorId: actor.userId,
      actorLabel: actor.handle,
      action: "listing.unfeatured",
      summary: `Listing ${listing.publicId} removed from ${listing.featuredTier} placement`,
      targetType: "listing",
      targetId: listing.publicId,
      metadata: { from: listing.featuredTier },
    });
    return updated;
  }

  const now = () => new Date();
  const tier = input.tier ?? "featured";
  const featuredUntil = new Date(now().getTime() + FEATURE_WINDOW_MS);
  const [updated] = await db
    .update(listings)
    .set({
      featured: true,
      featuredTier: tier,
      featuredUntil,
      // Featuring publishes a pending listing; other statuses stay as-is.
      ...(listing.status === "pending"
        ? {
            status: "approved" as const,
            publishedAt: listing.publishedAt ?? now(),
            statusChangedAt: now(),
          }
        : {}),
      updatedAt: now(),
    })
    .where(eq(listings.id, listing.id))
    .returning();
  if (!updated) {
    throw OpenTroveError.notFound(`Listing ${listing.publicId} not found`);
  }
  const until = featuredUntil.toISOString();
  await writeAudit(db, {
    stream: "moderation",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: "listing.featured",
    summary: `Listing ${listing.publicId} featured (${tier}) until ${until}`,
    targetType: "listing",
    targetId: listing.publicId,
    metadata: { tier, until, from: listing.status },
  });
  await hooks.afterModerationDecision({
    db,
    listing: updated,
    decision: { action: "approve", moderatorId: actor.userId, note: input.note, applied: true },
    settings: await loadSettingsContext(db),
  });
  return updated;
}

/** Maps a caught error onto a compact batch-outcome message. */
export function decisionError(error: unknown): string {
  if (error instanceof Error) {
    return error.message.replace(/^\[[A-Z_]+\]\s*/, "");
  }
  return "Decision failed";
}

/** Outcome of the 9C-5 assign/unassign endpoint. */
export interface ModerationAssignResult {
  listing: {
    id: string;
    publicId: string;
    status: string;
    statusChangedAt: string;
    assignedToUserId: string | null;
  };
  assignee: { id: string; handle: string } | null;
  action: "assigned" | "unassigned";
}

/**
 * Assigns (or unassigns) one listing to an admin/moderator. Audited on the
 * moderation stream so the inspector's assignment timeline and the SLA
 * columns reflect real staff activity. Unassignment (`assigneeId: null`)
 * clears the column without touching the SLA clock.
 */
export async function assignModeration(
  db: OpenTroveDatabase,
  actor: { userId: string; handle: string },
  listingIdOrPublicIdOrSlug: string,
  assigneeId: string | null,
): Promise<ModerationAssignResult> {
  const listing = await requireListing(listingIdOrPublicIdOrSlug);

  let assignee: { id: string; handle: string } | null = null;
  if (assigneeId !== null) {
    const [target] = await db
      .select({ id: user.id, handle: user.handle, role: user.role })
      .from(user)
      .where(eq(user.id, assigneeId))
      .limit(1);
    if (!target) {
      throw OpenTroveError.notFound(`Assignee ${assigneeId} not found`);
    }
    if (target.role !== "admin" && target.role !== "moderator") {
      throw OpenTroveError.validation("Assignee must be an admin or moderator");
    }
    assignee = { id: target.id, handle: target.handle };
  }

  const [updated] = await db
    .update(listings)
    .set({ assignedToUserId: assignee?.id ?? null, updatedAt: new Date() })
    .where(eq(listings.id, listing.id))
    .returning({
      id: listings.id,
      publicId: listings.publicId,
      status: listings.status,
      statusChangedAt: listings.statusChangedAt,
      assignedToUserId: listings.assignedToUserId,
    });
  if (!updated) {
    throw OpenTroveError.notFound(`Listing ${listing.publicId} not found`);
  }

  await writeAudit(db, {
    stream: "moderation",
    actorId: actor.userId,
    actorLabel: actor.handle,
    action: assignee ? "moderation.assigned" : "moderation.unassigned",
    summary: assignee
      ? `Listing ${listing.publicId} assigned to @${assignee.handle}`
      : `Listing ${listing.publicId} unassigned`,
    targetType: "listing",
    targetId: listing.publicId,
    metadata: { assigneeId: assignee?.id ?? null, assigneeHandle: assignee?.handle ?? null },
  });

  return {
    listing: {
      id: updated.id,
      publicId: updated.publicId,
      status: updated.status,
      statusChangedAt: updated.statusChangedAt.toISOString(),
      assignedToUserId: updated.assignedToUserId,
    },
    assignee,
    action: assignee ? "assigned" : "unassigned",
  };
}
