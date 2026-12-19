/**
 * Admin-role MCP tools: `opentrove-ops` control-plane workflows.
 *
 * Moderation decisions run through `@opentrove/core` moderation
 * services (identical to the REST admin plane, audit rows included);
 * direct table mutations (KYC, ban, report resolution) mirror the REST
 * route implementations column-for-column and append audit rows with
 * the same `AUD-` public-id convention.
 */
import { OpenTroveError } from "@opentrove/core";
import {
  type AuditStream,
  auditLogs,
  listings,
  type OpenTroveDatabase,
  reports,
  session,
  user,
} from "@opentrove/db";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";

import { defineTool, type McpToolDefinition } from "../types";
import { resolveListing } from "./user";

export const moderationActionValues = ["approve", "reject", "flag", "pause"] as const;
export const kycStatusValues = ["unverified", "pending", "verified"] as const;
export const reportStatusValues = ["resolved", "dismissed"] as const;

/** Next human-facing audit reference (`AUD-` + 5 random digits). */
function nextAuditPublicId(): string {
  return `AUD-${String(10000 + Math.floor(Math.random() * 90000))}`;
}

/** Audit writer mirroring `apps/web/src/lib/api/admin-audit.ts`. */
async function writeAudit(
  db: OpenTroveDatabase,
  event: {
    stream: AuditStream;
    actorId: string | null;
    actorLabel: string;
    action: string;
    summary: string;
    targetType: string;
    targetId: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await db.insert(auditLogs).values({
    publicId: nextAuditPublicId(),
    stream: event.stream,
    actorId: event.actorId,
    actorLabel: event.actorLabel.slice(0, 80),
    action: event.action.slice(0, 80),
    summary: event.summary,
    targetType: event.targetType.slice(0, 40),
    targetId: event.targetId.slice(0, 80),
    metadata: event.metadata ?? {},
  });
}

/** Resolves a user by uuid or handle. */
async function requireUser(db: OpenTroveDatabase, ref: string) {
  const trimmed = ref.trim().replace(/^@/, "");
  if (!trimmed) throw OpenTroveError.validation("A user reference is required");
  const [target] = await db
    .select()
    .from(user)
    .where(or(eq(user.id, trimmed), eq(user.handle, trimmed)))
    .limit(1);
  if (!target) throw OpenTroveError.notFound(`User ${ref} not found`);
  return target;
}

export function buildAdminTools(): McpToolDefinition[] {
  const listModerationQueue = defineTool({
    name: "list_moderation_queue",
    title: "List moderation queue",
    description:
      "Listings awaiting review (pending or flagged), risk-score ascending — the same ordering the ops moderation board uses.",
    role: "admin",
    scope: "moderation:queue",
    inputSchema: z.object({
      limit: z.number().int().min(1).max(100).default(25),
    }),
    async handler(input, ctx) {
      const rows = await ctx.instance.services.moderation.openQueue(input.limit);
      return {
        items: rows.map((listing) => ({
          publicId: listing.publicId,
          title: listing.title,
          status: listing.status,
          riskScore: listing.riskScore,
          riskReasons: listing.riskReasons,
          similarityFlag: listing.similarityFlag,
          priceCents: listing.priceCents,
          currency: listing.currency,
          createdAt: listing.createdAt,
        })),
        total: rows.length,
      };
    },
  });

  const decideListing = defineTool({
    name: "decide_listing",
    title: "Decide listing",
    description:
      "Apply a moderation decision (approve, reject, flag, pause) to a listing. Writes the audit trail and dispatches webhooks through the core pipeline.",
    role: "admin",
    scope: "moderation:resolve",
    inputSchema: z.object({
      listing: z.string().min(1).describe("Listing reference (uuid, `AD-xxxx`, or slug)"),
      action: z.enum(moderationActionValues),
      note: z.string().max(500).optional().describe("Moderator note (required spirit for rejects)"),
    }),
    async handler(input, ctx) {
      const listing = await resolveListing(ctx.db, input.listing);
      const result = await ctx.instance.services.moderation.decide({
        listingId: listing.id,
        action: input.action,
        moderatorId: ctx.actor.userId,
        ...(input.note !== undefined ? { note: input.note } : {}),
      });
      return {
        listing: {
          publicId: result.listing.publicId,
          status: result.listing.status,
          rejectionReason: result.listing.rejectionReason,
        },
        auditPublicId: result.auditPublicId,
      };
    },
  });

  const getListingRisk = defineTool({
    name: "get_listing_risk",
    title: "Get listing risk",
    description:
      "Trust-engine risk dossier for a listing: score, matched signals, similarity flags, seller trust profile, and moderation history.",
    role: "admin",
    scope: "risk:read",
    inputSchema: z.object({
      listing: z.string().min(1).describe("Listing reference (uuid, `AD-xxxx`, or slug)"),
    }),
    async handler(input, ctx) {
      const listing = await resolveListing(ctx.db, input.listing);
      const [seller] = await ctx.db
        .select({
          id: user.id,
          handle: user.handle,
          name: user.name,
          kycStatus: user.kycStatus,
          trustScore: user.trustScore,
          banned: user.banned,
        })
        .from(user)
        .where(eq(user.id, listing.userId))
        .limit(1);
      const auditTrail = await ctx.db
        .select({
          publicId: auditLogs.publicId,
          action: auditLogs.action,
          summary: auditLogs.summary,
          actorLabel: auditLogs.actorLabel,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .where(and(eq(auditLogs.targetType, "listing"), eq(auditLogs.targetId, listing.publicId)))
        .orderBy(desc(auditLogs.createdAt))
        .limit(10);
      return {
        listing: {
          publicId: listing.publicId,
          title: listing.title,
          status: listing.status,
          riskScore: listing.riskScore,
          riskReasons: listing.riskReasons,
          similarityFlag: listing.similarityFlag,
          attributes: listing.attributes,
          createdAt: listing.createdAt,
        },
        seller: seller ?? null,
        auditTrail,
      };
    },
  });

  const listReports = defineTool({
    name: "list_reports",
    title: "List abuse reports",
    description: "Community abuse reports, newest first. Filter by status or severity.",
    role: "admin",
    scope: "abuse:reports",
    inputSchema: z.object({
      status: z.enum(["open", "resolved", "dismissed"]).optional(),
      severity: z.enum(["low", "medium", "high"]).optional(),
      limit: z.number().int().min(1).max(100).default(25),
    }),
    async handler(input, ctx) {
      const conditions = [
        input.status !== undefined ? eq(reports.status, input.status) : undefined,
        input.severity !== undefined ? eq(reports.severity, input.severity) : undefined,
      ].filter(Boolean);
      const rows = await ctx.db
        .select({
          id: reports.id,
          publicId: reports.publicId,
          listingPublicId: listings.publicId,
          listingTitle: listings.title,
          reason: reports.reason,
          details: reports.details,
          severity: reports.severity,
          status: reports.status,
          reporterId: reports.reporterId,
          resolvedBy: reports.resolvedBy,
          resolvedAt: reports.resolvedAt,
          resolutionNote: reports.resolutionNote,
          createdAt: reports.createdAt,
        })
        .from(reports)
        .innerJoin(listings, eq(reports.listingId, listings.id))
        .where(conditions.length > 0 ? sql`${sql.join(conditions, sql` and `)}` : undefined)
        .orderBy(desc(reports.createdAt))
        .limit(input.limit);
      return { reports: rows, total: rows.length };
    },
  });

  const resolveReport = defineTool({
    name: "resolve_report",
    title: "Resolve abuse report",
    description:
      "Resolve or dismiss an abuse report (id may be the uuid or `RPT-xxxxx`). Stamps the resolver and appends a moderation audit row.",
    role: "admin",
    scope: "abuse:reports",
    inputSchema: z.object({
      reportId: z.string().min(1),
      status: z.enum(reportStatusValues),
      resolutionNote: z.string().max(1000).optional(),
    }),
    async handler(input, ctx) {
      const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const idOrPublicId = input.reportId.trim();
      const [report] = await ctx.db
        .select()
        .from(reports)
        .where(
          UUID_RE.test(idOrPublicId)
            ? eq(reports.id, idOrPublicId)
            : eq(reports.publicId, idOrPublicId.toUpperCase()),
        )
        .limit(1);
      if (!report) throw OpenTroveError.notFound(`Report ${input.reportId} not found`);

      const [updated] = await ctx.db
        .update(reports)
        .set({
          status: input.status,
          resolutionNote: input.resolutionNote ?? null,
          resolvedBy: ctx.actor.userId,
          resolvedAt: new Date(),
        })
        .where(eq(reports.id, report.id))
        .returning();
      if (!updated) throw new Error("Failed to resolve report");

      await writeAudit(ctx.db, {
        stream: "moderation",
        actorId: ctx.actor.userId,
        actorLabel: ctx.actor.handle,
        action: input.status === "resolved" ? "report.resolved" : "report.dismissed",
        summary: `Report ${report.publicId} (${report.severity}) ${input.status}${input.resolutionNote ? `: ${input.resolutionNote}` : ""}`,
        targetType: "report",
        targetId: report.publicId,
        metadata: {
          from: report.status,
          to: input.status,
          severity: report.severity,
          reason: report.reason,
          note: input.resolutionNote ?? null,
        },
      });
      return {
        report: {
          publicId: updated.publicId,
          status: updated.status,
          resolutionNote: updated.resolutionNote,
          resolvedBy: updated.resolvedBy,
        },
      };
    },
  });

  const listUsers = defineTool({
    name: "list_users",
    title: "List users",
    description: "Search user accounts by name, handle, or email; optionally filter by role.",
    role: "admin",
    scope: "users:manage",
    inputSchema: z.object({
      q: z.string().max(80).optional(),
      role: z.enum(["user", "admin", "moderator"]).optional(),
      limit: z.number().int().min(1).max(50).default(20),
    }),
    async handler(input, ctx) {
      const conditions = [
        input.q
          ? or(
              ilike(user.name, `%${input.q}%`),
              ilike(user.handle, `%${input.q}%`),
              ilike(user.email, `%${input.q}%`),
            )
          : undefined,
        input.role !== undefined ? eq(user.role, input.role) : undefined,
      ].filter(Boolean);
      const rows = await ctx.db
        .select({
          id: user.id,
          handle: user.handle,
          name: user.name,
          email: user.email,
          role: user.role,
          kycStatus: user.kycStatus,
          trustScore: user.trustScore,
          banned: user.banned,
          banReason: user.banReason,
          createdAt: user.createdAt,
        })
        .from(user)
        .where(conditions.length > 0 ? sql`${sql.join(conditions, sql` and `)}` : undefined)
        .orderBy(desc(user.createdAt))
        .limit(input.limit);
      return { users: rows, total: rows.length };
    },
  });

  const setKycStatus = defineTool({
    name: "set_kyc_status",
    title: "Set KYC status",
    description:
      "Issue or revoke a seller's KYC badge (`unverified | pending | verified`). Verifying lifts trust to a floor of 85; audited on the trust stream.",
    role: "admin",
    scope: "kyc:badges",
    inputSchema: z.object({
      userId: z.string().min(1).describe("User uuid or handle"),
      status: z.enum(kycStatusValues),
    }),
    async handler(input, ctx) {
      const target = await requireUser(ctx.db, input.userId);
      const [updated] = await ctx.db
        .update(user)
        .set({
          kycStatus: input.status,
          ...(input.status === "verified"
            ? { trustScore: sql`greatest(${user.trustScore}, 85)` }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(user.id, target.id))
        .returning();
      if (!updated) throw new Error("Failed to update KYC status");

      await writeAudit(ctx.db, {
        stream: "trust",
        actorId: ctx.actor.userId,
        actorLabel: ctx.actor.handle,
        action: `user.kyc.${input.status}`,
        summary: `KYC for ${target.handle} set to ${input.status}`,
        targetType: "user",
        targetId: target.handle,
        metadata: { from: target.kycStatus, to: input.status },
      });
      return {
        user: {
          id: updated.id,
          handle: updated.handle,
          kycStatus: updated.kycStatus,
          trustScore: updated.trustScore,
        },
      };
    },
  });

  const banUser = defineTool({
    name: "ban_user",
    title: "Ban user",
    description:
      "Ban a user (optionally for N days) and revoke their live sessions. Mirrors the REST ban route's column updates; audited on the trust stream.",
    role: "admin",
    scope: "users:manage",
    inputSchema: z.object({
      userId: z.string().min(1).describe("User uuid or handle"),
      reason: z.string().min(4).max(500),
      days: z.number().int().min(1).max(365).optional().describe("Omit for a permanent ban"),
    }),
    async handler(input, ctx) {
      const target = await requireUser(ctx.db, input.userId);
      const banExpires = input.days
        ? new Date(Date.now() + input.days * 24 * 60 * 60 * 1000)
        : null;
      const [updated] = await ctx.db
        .update(user)
        .set({ banned: true, banReason: input.reason, banExpires, updatedAt: new Date() })
        .where(eq(user.id, target.id))
        .returning();
      if (!updated) throw new Error("Failed to ban user");
      // Better Auth revokes live sessions on ban — do the same directly.
      await ctx.db.delete(session).where(eq(session.userId, target.id));

      await writeAudit(ctx.db, {
        stream: "trust",
        actorId: ctx.actor.userId,
        actorLabel: ctx.actor.handle,
        action: "user.banned",
        summary: `Banned ${target.handle}${input.days ? ` for ${input.days}d` : ""}: ${input.reason}`,
        targetType: "user",
        targetId: target.handle,
        metadata: { reason: input.reason, days: input.days ?? null },
      });
      return {
        user: {
          id: updated.id,
          handle: updated.handle,
          banned: updated.banned,
          banReason: updated.banReason,
          banExpires: updated.banExpires,
        },
        sessionsRevoked: true,
      };
    },
  });

  const unbanUser = defineTool({
    name: "unban_user",
    title: "Unban user",
    description: "Lift a user's ban and clear the ban metadata; audited on the trust stream.",
    role: "admin",
    scope: "users:manage",
    inputSchema: z.object({ userId: z.string().min(1).describe("User uuid or handle") }),
    async handler(input, ctx) {
      const target = await requireUser(ctx.db, input.userId);
      const [updated] = await ctx.db
        .update(user)
        .set({ banned: false, banReason: null, banExpires: null, updatedAt: new Date() })
        .where(eq(user.id, target.id))
        .returning();
      if (!updated) throw new Error("Failed to unban user");

      await writeAudit(ctx.db, {
        stream: "trust",
        actorId: ctx.actor.userId,
        actorLabel: ctx.actor.handle,
        action: "user.unbanned",
        summary: `Unbanned ${target.handle}`,
        targetType: "user",
        targetId: target.handle,
        metadata: { previousReason: target.banReason },
      });
      return { user: { id: updated.id, handle: updated.handle, banned: updated.banned } };
    },
  });

  const platformOverview = defineTool({
    name: "platform_overview",
    title: "Platform overview",
    description:
      "Live marketplace KPIs: users, listings by status, open reports, conversations/messages, favorites, and recent audit volume — the ops Bento in one call.",
    role: "admin",
    scope: "analytics:read",
    inputSchema: z.object({}),
    async handler(_input, ctx) {
      const stats = await ctx.db.execute(sql`
        select
          (select count(*) from "user") as users,
          (select count(*) from "user" where kyc_status = 'verified') as verified_sellers,
          (select count(*) from "user" where banned) as banned_users,
          (select count(*) from listings) as listings_total,
          (select count(*) from listings where status = 'approved') as listings_approved,
          (select count(*) from listings where status in ('pending', 'flagged')) as moderation_queue,
          (select count(*) from listings where status = 'sold') as listings_sold,
          (select count(*) from reports where status = 'open') as open_reports,
          (select count(*) from conversations) as conversations,
          (select count(*) from messages) as messages,
          (select count(*) from favorites) as favorites,
          (select count(*) from webhooks where is_active) as active_webhooks,
          (select count(*) from audit_logs where created_at > now() - interval '24 hours') as audit_24h
      `);
      const row = stats.rows[0] ?? {};
      const numeric = (value: unknown): number => Number(value ?? 0);
      return {
        users: {
          total: numeric(row.users),
          verifiedSellers: numeric(row.verified_sellers),
          banned: numeric(row.banned_users),
        },
        listings: {
          total: numeric(row.listings_total),
          approved: numeric(row.listings_approved),
          moderationQueue: numeric(row.moderation_queue),
          sold: numeric(row.listings_sold),
        },
        reports: { open: numeric(row.open_reports) },
        messaging: {
          conversations: numeric(row.conversations),
          messages: numeric(row.messages),
        },
        engagement: { favorites: numeric(row.favorites) },
        ops: {
          activeWebhooks: numeric(row.active_webhooks),
          auditEvents24h: numeric(row.audit_24h),
        },
      };
    },
  });

  const listAuditLogs = defineTool({
    name: "list_audit_logs",
    title: "List audit logs",
    description:
      "Recent ops audit trail (moderation, billing, trust streams) with actor, action, and target filters.",
    role: "admin",
    scope: "analytics:read",
    inputSchema: z.object({
      stream: z.enum(["moderation", "billing", "trust"]).optional(),
      action: z
        .string()
        .max(80)
        .optional()
        .describe("Dot-namespaced action prefix, e.g. `listing.`"),
      limit: z.number().int().min(1).max(100).default(25),
    }),
    async handler(input, ctx) {
      const conditions = [
        input.stream !== undefined ? eq(auditLogs.stream, input.stream) : undefined,
        input.action !== undefined ? ilike(auditLogs.action, `${input.action}%`) : undefined,
      ].filter(Boolean);
      const rows = await ctx.db
        .select({
          publicId: auditLogs.publicId,
          stream: auditLogs.stream,
          actorLabel: auditLogs.actorLabel,
          action: auditLogs.action,
          summary: auditLogs.summary,
          targetType: auditLogs.targetType,
          targetId: auditLogs.targetId,
          metadata: auditLogs.metadata,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .where(conditions.length > 0 ? sql`${sql.join(conditions, sql` and `)}` : undefined)
        .orderBy(desc(auditLogs.createdAt))
        .limit(input.limit);
      return { logs: rows, total: rows.length };
    },
  });

  return [
    listModerationQueue,
    decideListing,
    getListingRisk,
    listReports,
    resolveReport,
    listUsers,
    setKycStatus,
    banUser,
    unbanUser,
    platformOverview,
    listAuditLogs,
  ];
}
