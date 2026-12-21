/**
 * Moderation service: decisions (approve/reject/flag/pause) with audit
 * logging, plus community report submission — both wired into the plugin
 * hook pipeline so webhooks and future governance plugins react.
 */

import type { OpenTroveDatabase } from "@opentrove/db";
import { auditLogs, type Listing, listings, type Report, reports } from "@opentrove/db";
import { eq, sql } from "drizzle-orm";
import { OpenTroveError } from "../errors";
import type {
  HookRunners,
  ModerationAfterContext,
  PlatformSettingsContext,
} from "../plugins/types";

export type ModerationAction = "approve" | "reject" | "flag" | "pause";

const STATUS_BY_ACTION: Record<ModerationAction, Listing["status"]> = {
  approve: "approved",
  reject: "rejected",
  flag: "flagged",
  pause: "paused",
};

export interface ModerationDecisionInput {
  listingId: string;
  action: ModerationAction;
  moderatorId?: string | null;
  note?: string;
}

export interface ModerationDecisionResult {
  listing: Listing;
  auditPublicId: string;
}

function nextAuditPublicId(): string {
  return `AUD-${String(10000 + Math.floor(Math.random() * 90000))}`;
}

async function loadSettings(db: OpenTroveDatabase): Promise<PlatformSettingsContext | null> {
  const { platformSettings } = await import("@opentrove/db");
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

/** Applies a moderation decision with plugin hooks + audit trail. */
export async function decideModeration(
  db: OpenTroveDatabase,
  hooks: HookRunners,
  input: ModerationDecisionInput,
): Promise<ModerationDecisionResult> {
  const [existing] = await db
    .select()
    .from(listings)
    .where(eq(listings.id, input.listingId))
    .limit(1);
  if (!existing) {
    throw OpenTroveError.notFound(`Listing ${input.listingId} not found`);
  }

  const settings = await loadSettings(db);
  const decision = {
    action: input.action,
    moderatorId: input.moderatorId ?? null,
    note: input.note,
  };

  await hooks.beforeModerationDecision({ db, listing: existing, decision, settings });

  const status = STATUS_BY_ACTION[input.action];
  const publishedAt =
    status === "approved" ? (existing.publishedAt ?? new Date()) : existing.publishedAt;

  const [updated] = await db
    .update(listings)
    .set({
      status,
      publishedAt,
      rejectionReason: input.action === "reject" ? (input.note ?? "Rejected by moderation") : null,
      updatedAt: new Date(),
      // Restart the SLA aging clock on every moderation transition.
      statusChangedAt: new Date(),
    })
    .where(eq(listings.id, existing.id))
    .returning();
  if (!updated) {
    throw new Error("Failed to apply moderation decision");
  }

  const auditPublicId = nextAuditPublicId();
  await db.insert(auditLogs).values({
    publicId: auditPublicId,
    stream: "moderation",
    actorId: input.moderatorId ?? null,
    actorLabel: input.moderatorId ? `Moderator ${input.moderatorId}` : "System",
    action: `listing.${input.action}`,
    summary: `Listing ${existing.publicId} moved to ${status}${input.note ? `: ${input.note}` : ""}`,
    targetType: "listing",
    targetId: existing.publicId,
    metadata: { from: existing.status, to: status },
  });

  const afterContext: ModerationAfterContext = {
    db,
    listing: updated,
    decision: { ...decision, applied: true },
    settings,
  };
  await hooks.afterModerationDecision(afterContext);

  return { listing: updated, auditPublicId };
}

export interface SubmitReportInput {
  listingId: string;
  reporterId: string;
  reason: string;
  details?: string;
  severity?: Report["severity"];
}

function nextReportPublicId(): string {
  return `RPT-${String(10000 + Math.floor(Math.random() * 90000))}`;
}

/** Files a community report and fires `onReportSubmitted` hooks. */
export async function submitReport(
  db: OpenTroveDatabase,
  hooks: HookRunners,
  input: SubmitReportInput,
): Promise<Report> {
  if (input.reason.trim().length < 4) {
    throw OpenTroveError.validation("Report reason must be at least 4 characters");
  }
  const [listing] = await db
    .select()
    .from(listings)
    .where(eq(listings.id, input.listingId))
    .limit(1);
  if (!listing) {
    throw OpenTroveError.notFound(`Listing ${input.listingId} not found`);
  }

  const [report] = await db
    .insert(reports)
    .values({
      publicId: nextReportPublicId(),
      listingId: input.listingId,
      reporterId: input.reporterId,
      reason: input.reason,
      details: input.details,
      severity: input.severity ?? "medium",
    })
    .returning();
  if (!report) {
    throw new Error("Failed to file report");
  }

  await hooks.onReportSubmitted({ db, report, listing });

  return report;
}

/** Simple feed of open moderation queue items (admin). */
export async function openModerationQueue(db: OpenTroveDatabase, limit = 20) {
  return db
    .select()
    .from(listings)
    .where(sql`${listings.status} in ('pending', 'flagged')`)
    .orderBy(sql`${listings.riskScore} asc`, sql`${listings.createdAt} desc`)
    .limit(limit);
}
