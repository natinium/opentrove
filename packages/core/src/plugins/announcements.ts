/**
 * The Announcements plugin: manages the live storefront notice bar.
 * Exposes `GET /current` and admin-only `POST /publish` plugin endpoints
 * plus the `publish_announcement` MCP tool for Admin Ops agents.
 */

import { announcements } from "@opentrove/db";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { OpenTroveError } from "../errors";
import type { OpenTrovePlugin, PluginEndpointContext } from "./types";

export const ANNOUNCEMENTS_PLUGIN_ID = "opentrove-announcements" as const;

export const PublishAnnouncementSchema = z.object({
  text: z.string().min(4).max(280),
  variant: z.enum(["nebula", "royal", "aurora"]).default("nebula"),
});

export type PublishAnnouncementInput = z.infer<typeof PublishAnnouncementSchema>;

/** Publishes a new announcement and deactivates the previous one atomically. */
export async function publishAnnouncement(
  ctx: Pick<PluginEndpointContext, "db"> & { actorId?: string | null },
  input: PublishAnnouncementInput,
) {
  return ctx.db.transaction(async (tx) => {
    const [created] = await tx
      .insert(announcements)
      .values({
        text: input.text,
        variant: input.variant,
        isActive: true,
        updatedBy: ctx.actorId ?? null,
        updatedAt: new Date(),
      })
      .returning();
    if (!created) {
      throw new Error("Failed to create announcement");
    }

    // Deactivate every other announcement in the same transaction.
    await tx.update(announcements).set({ isActive: false }).where(eq(announcements.isActive, true));

    // Re-activate the fresh row (insert default applied it already; the
    // update above flipped it, so restore).
    await tx.update(announcements).set({ isActive: true }).where(eq(announcements.id, created.id));

    return created;
  });
}

/** Factory: `announcementsPlugin()`. */
export function announcementsPlugin(): OpenTrovePlugin {
  return {
    id: ANNOUNCEMENTS_PLUGIN_ID,
    name: "OpenTrove Announcements",
    version: "0.2.0",
    endpoints: {
      "/current": {
        method: "GET",
        path: "/current",
        summary: "Fetch the active storefront announcement.",
        adminOnly: false,
        async handler(ctx) {
          const [current] = await ctx.db
            .select()
            .from(announcements)
            .where(eq(announcements.isActive, true))
            .orderBy(desc(announcements.updatedAt))
            .limit(1);
          return { status: 200, json: { announcement: current ?? null } };
        },
      },
      "/publish": {
        method: "POST",
        path: "/publish",
        summary: "Publish a new storefront announcement (admin).",
        adminOnly: true,
        async handler(ctx) {
          const parsed = PublishAnnouncementSchema.safeParse(ctx.body);
          if (!parsed.success) {
            throw OpenTroveError.validation("Invalid announcement payload", parsed.error.issues);
          }
          const created = await publishAnnouncement(
            { db: ctx.db, actorId: ctx.actorId },
            parsed.data,
          );
          return { status: 201, json: { announcement: created } };
        },
      },
    },
    mcpTools: [
      {
        name: "publish_announcement",
        description: "Publish a new live storefront announcement bar. Admin role required.",
        roles: ["admin"],
        async handler(input, toolCtx) {
          const parsed = PublishAnnouncementSchema.safeParse(input);
          if (!parsed.success) {
            throw OpenTroveError.validation("Invalid announcement payload", parsed.error.issues);
          }
          return publishAnnouncement({ db: toolCtx.db, actorId: toolCtx.actorId }, parsed.data);
        },
      },
      {
        name: "get_current_announcement",
        description: "Fetch the currently active storefront announcement.",
        roles: ["user", "admin"],
        async handler(_input, toolCtx) {
          const [current] = await toolCtx.db
            .select()
            .from(announcements)
            .where(eq(announcements.isActive, true))
            .orderBy(desc(announcements.updatedAt))
            .limit(1);
          return { announcement: current ?? null };
        },
      },
    ],
  };
}
