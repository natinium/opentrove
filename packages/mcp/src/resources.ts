/**
 * MCP resources: read-only context surfaces exposed alongside tools.
 *
 * URIs are either exact (`opentrove://status`) or single-parameter
 * templates (`listing://{ref}`). Admin-only resources are filtered from
 * `resources/list` and rejected on `resources/read` for user actors —
 * mirroring the tool role gates.
 */
import { announcements } from "@opentrove/db";
import { desc, eq, sql } from "drizzle-orm";

import { OPENTROVE_VERSION } from "./identity";
import { resolveListing } from "./tools/user";
import { type McpResourceDefinition, type McpToolCallContext, roleAllows } from "./types";

const TEMPLATE_RE = /^\{(\w+)\}$/;

/** Matches a definition URI (`listing://{ref}`) against a concrete URI. */
function matchUri(definitionUri: string, uri: string): Record<string, string> | null {
  const defParts = definitionUri.split("/");
  const uriParts = uri.split("/");
  if (defParts.length !== uriParts.length) return null;
  const params: Record<string, string> = {};
  for (let index = 0; index < defParts.length; index += 1) {
    const defPart = defParts[index] ?? "";
    const uriPart = decodeURIComponent(uriParts[index] ?? "");
    const param = TEMPLATE_RE.exec(defPart);
    if (param) {
      params[param[1] ?? ""] = uriPart;
    } else if (defPart !== uriPart) {
      return null;
    }
  }
  return params;
}

export function buildResources(): McpResourceDefinition[] {
  return [
    {
      uri: "opentrove://status",
      name: "OpenTrove server status",
      description:
        "Server identity, protocol version, and live marketplace counters (listings, users, open reports).",
      mimeType: "application/json",
      role: "both",
      async read(_uri, _params, ctx) {
        const stats = await ctx.db.execute(sql`
          select
            (select count(*) from listings where status = 'approved') as approved_listings,
            (select count(*) from "user") as users,
            (select count(*) from reports where status = 'open') as open_reports
        `);
        const row = stats.rows[0] ?? {};
        return {
          server: "opentrove-mcp",
          version: OPENTROVE_VERSION,
          protocolVersions: ["2025-06-18", "2025-03-26", "2024-11-05"],
          marketplace: {
            approvedListings: Number(row.approved_listings ?? 0),
            users: Number(row.users ?? 0),
            openReports: Number(row.open_reports ?? 0),
          },
        };
      },
    },
    {
      uri: "opentrove://categories",
      name: "Category catalog",
      description: "Every category with its slug, icon, and dynamic attribute schema.",
      mimeType: "application/json",
      role: "both",
      async read(_uri, _params, ctx) {
        return { categories: await ctx.instance.services.categories.list() };
      },
    },
    {
      uri: "announcement://current",
      name: "Current announcement",
      description: "The live storefront announcement bar, if any.",
      mimeType: "application/json",
      role: "both",
      async read(_uri, _params, ctx) {
        const [current] = await ctx.db
          .select()
          .from(announcements)
          .where(eq(announcements.isActive, true))
          .orderBy(desc(announcements.updatedAt))
          .limit(1);
        return { announcement: current ?? null };
      },
    },
    {
      uri: "listing://{ref}",
      name: "Listing detail",
      description:
        "One listing by uuid, `AD-xxxx` public id, or slug — same visibility rules as the get_listing tool.",
      mimeType: "application/json",
      role: "both",
      async read(_uri, params, ctx) {
        const listing = await resolveListing(ctx.db, params.ref ?? "");
        const isOwner = listing.userId === ctx.actor.userId;
        const isStaff = ctx.actor.role === "admin" || ctx.actor.role === "moderator";
        if (listing.status !== "approved" && !isOwner && !isStaff) {
          throw new Error(`Listing ${params.ref ?? ""} not found`);
        }
        return { listing };
      },
    },
    {
      uri: "opentrove://admin/reports",
      name: "Open abuse reports",
      description: "All open community abuse reports, newest first (admin role required).",
      mimeType: "application/json",
      role: "admin",
      async read(_uri, _params, ctx) {
        const { reports } = await import("@opentrove/db");
        const rows = await ctx.db
          .select()
          .from(reports)
          .where(eq(reports.status, "open"))
          .orderBy(desc(reports.createdAt))
          .limit(100);
        return { reports: rows, total: rows.length };
      },
    },
  ];
}

/** Resource collection helpers bound to an actor context. */
export class McpResourceRouter {
  constructor(private readonly definitions: readonly McpResourceDefinition[]) {}

  /** Visible for `resources/list` (role-filtered). */
  list(actorRole: string) {
    return this.definitions
      .filter((definition) => roleAllows(definition.role, actorRole))
      .map(({ uri, name, description, mimeType }) => ({ uri, name, description, mimeType }));
  }

  /** Resolves and reads a concrete URI (role-enforced). */
  async read(uri: string, ctx: McpToolCallContext): Promise<Record<string, unknown>> {
    for (const definition of this.definitions) {
      const params = matchUri(definition.uri, uri);
      if (!params) continue;
      if (!roleAllows(definition.role, ctx.actor.role)) {
        throw new Error(`FORBIDDEN: resource "${uri}" requires the ${definition.role} role`);
      }
      const payload = await definition.read(uri, params, ctx);
      return {
        contents: [{ uri, mimeType: definition.mimeType, text: JSON.stringify(payload, null, 2) }],
      };
    }
    throw new Error(`Unknown resource: ${uri}`);
  }
}
