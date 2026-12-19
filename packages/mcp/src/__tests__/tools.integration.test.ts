/**
 * Dual-role tool integration against the live Neon dev branch: real
 * OpenTrove instance, real API-key rows, real marketplace pipeline
 * (create -> moderation -> decide; report -> resolve; favorites; chat).
 * Skips cleanly in CI (no DATABASE_URL).
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

for (const file of [".env.local", ".env"]) {
  const envUrl = new URL(`../../../../${file}`, import.meta.url);
  if (existsSync(envUrl)) {
    config({ path: fileURLToPath(envUrl), override: true });
  }
}

import { defaultKeyHasher } from "@better-auth/api-key";
import {
  defaultOpenTrovePlugins,
  defineOpenTroveConfig,
  InMemoryStorageProvider,
  OPENTROVE_BRAND,
  OPENTROVE_CURRENCIES,
  type OpenTroveInstance,
} from "@opentrove/core";
import { apikey, ensureDatabaseReady, getDb, user } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { resolveMcpActorFromApiKey } from "../auth";
import { createMcpServer } from "../server";
import type { McpActor } from "../types";

const integration = describe.skipIf(
  !process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"),
);

const createdUserIds: string[] = [];
let sellerActor: McpActor | null = null;
let buyerActor: McpActor | null = null;
let adminActor: McpActor | null = null;
let instance: OpenTroveInstance;
let server: ReturnType<typeof createMcpServer>;
let createdPublicId = "";

/** Unwraps a provisioned actor, failing the suite loudly when absent. */
function req(actor: McpActor | null): McpActor {
  if (!actor) throw new Error("actor was not provisioned");
  return actor;
}

async function provision(
  role: "user" | "admin",
  handlePrefix: string,
): Promise<{ actor: McpActor; key: string }> {
  const db = getDb();
  const [row] = await db
    .insert(user)
    .values({
      name: `MCP Tools ${role}`,
      email: `mcp-tools-${handlePrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@opentrove.test`,
      handle: `${handlePrefix}${Math.random().toString(36).slice(2, 8)}`,
      role,
      kycStatus: "verified",
      trustScore: role === "user" ? 88 : 95,
    })
    .returning();
  if (!row) throw new Error("provisioning failed: insert user returned no row");
  createdUserIds.push(row.id);
  const rawKey = `ot_mcp_tools_${role}_${Date.now()}`;
  await db.insert(apikey).values({
    name: `mcp-tools-${role}`,
    start: rawKey.slice(0, 8),
    prefix: "ot_",
    key: await defaultKeyHasher(rawKey),
    referenceId: row.id,
    permissions: null,
  });
  const actor = await resolveMcpActorFromApiKey(db, rawKey);
  if (!actor) throw new Error("provisioning failed: key did not resolve");
  return { actor, key: rawKey };
}

integration("dual-role MCP tools (live dev branch)", () => {
  beforeAll(async () => {
    await ensureDatabaseReady();
    const db = getDb();
    const seller = await provision("user", "tseller");
    const buyer = await provision("user", "tbuyer");
    const admin = await provision("admin", "tadmin");
    sellerActor = seller.actor;
    buyerActor = buyer.actor;
    adminActor = admin.actor;

    instance = defineOpenTroveConfig({
      db,
      brand: {
        name: OPENTROVE_BRAND.name,
        tagline: OPENTROVE_BRAND.tagline,
        defaultCurrency: "USD",
        supportedCurrencies: OPENTROVE_CURRENCIES,
      },
      storage: { provider: new InMemoryStorageProvider() },
      plugins: defaultOpenTrovePlugins(),
    });
    server = createMcpServer({ instance });
  });

  afterAll(async () => {
    if (createdUserIds.length === 0) return;
    const db = getDb();
    for (const id of createdUserIds) {
      await db
        .delete(user)
        .where(eq(user.id, id))
        .catch(() => {});
    }
  });

  it("returns the actor profile from whoami", async () => {
    const response = (await server.handle(
      { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "whoami", arguments: {} } },
      { actor: req(sellerActor), db: getDb(), instance },
    )) as { result: { content: Array<{ text: string }> } };
    const profile = JSON.parse(response.result.content[0]?.text ?? "{}") as {
      handle: string;
      role: string;
      counts: { listings: number };
    };
    expect(profile.role).toBe("user");
    expect(profile.handle).toBe(req(sellerActor).handle);
    expect(profile.counts).toHaveProperty("listings");
  });

  it("searches seeded approved listings", async () => {
    const response = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "search_listings", arguments: { limit: 5 } },
      },
      { actor: req(buyerActor), db: getDb(), instance },
    )) as { result: { content: Array<{ text: string }> } };
    const payload = JSON.parse(response.result.content[0]?.text ?? "{}") as {
      items: Array<Record<string, unknown>>;
      total: number;
    };
    expect(Array.isArray(payload.items)).toBe(true);
    expect(payload.items.length).toBeLessThanOrEqual(5);
    for (const item of payload.items) {
      expect(item.status).toBe("approved");
    }
  });

  it("creates a listing through the trust pipeline, then admin-decides it", async () => {
    const db = getDb();
    const createResponse = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "create_listing",
          arguments: {
            title: "MCP tool test Ubuntu laptop",
            description: "Clean working laptop sold via the MCP integration test suite.",
            categorySlug: "electronics",
            priceCents: 25000,
            currency: "USD",
            condition: "good",
            locationSlug: "addis-ababa-et",
            isNegotiable: true,
            attributes: { brand: "OpenTroveTest" },
          },
        },
      },
      { actor: req(sellerActor), db, instance },
    )) as { result: { content: Array<{ text: string }> } };
    const created = JSON.parse(createResponse.result.content[0]?.text ?? "{}") as {
      listing: { publicId: string; status: string; riskScore: number };
    };
    expect(created.listing.publicId).toMatch(/^AD-/);
    expect(["pending", "approved", "flagged"]).toContain(created.listing.status);
    createdPublicId = created.listing.publicId;

    // User key cannot moderate.
    const denial = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: {
          name: "decide_listing",
          arguments: { listing: createdPublicId, action: "approve" },
        },
      },
      { actor: req(buyerActor), db, instance },
    )) as { result: { isError?: boolean; content: Array<{ text: string }> } };
    expect(denial.result.isError).toBe(true);
    expect(denial.result.content[0]?.text).toContain("FORBIDDEN");

    // Admin key approves through the core moderation pipeline.
    const decision = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: {
          name: "decide_listing",
          arguments: { listing: createdPublicId, action: "approve", note: "mcp integration" },
        },
      },
      { actor: req(adminActor), db, instance },
    )) as { result: { content: Array<{ text: string }> } };
    const decided = JSON.parse(decision.result.content[0]?.text ?? "{}") as {
      listing: { status: string };
      auditPublicId: string;
    };
    expect(decided.listing.status).toBe("approved");
    expect(decided.auditPublicId).toMatch(/^AUD-/);
  });

  it("files a community report and resolves it from the admin tools", async () => {
    const db = getDb();
    const reportResponse = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 6,
        method: "tools/call",
        params: {
          name: "report_listing",
          arguments: {
            listing: createdPublicId,
            reason: "integration test report",
            severity: "low",
          },
        },
      },
      { actor: req(buyerActor), db, instance },
    )) as { result: { content: Array<{ text: string }> } };
    const filed = JSON.parse(reportResponse.result.content[0]?.text ?? "{}") as {
      report: { publicId: string; status: string };
    };
    expect(filed.report.status).toBe("open");

    const resolveResponse = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 7,
        method: "tools/call",
        params: {
          name: "resolve_report",
          arguments: {
            reportId: filed.report.publicId,
            status: "dismissed",
            resolutionNote: "not abuse",
          },
        },
      },
      { actor: req(adminActor), db, instance },
    )) as { result: { content: Array<{ text: string }> } };
    const resolved = JSON.parse(resolveResponse.result.content[0]?.text ?? "{}") as {
      report: { status: string; resolvedBy: string };
    };
    expect(resolved.report.status).toBe("dismissed");
    expect(resolved.report.resolvedBy).toBe(req(adminActor).userId);
  });

  it("manages the watchlist with save/unsave round-trip", async () => {
    const db = getDb();
    const save = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 8,
        method: "tools/call",
        params: { name: "save_listing", arguments: { listing: createdPublicId } },
      },
      { actor: req(buyerActor), db, instance },
    )) as { result: { content: Array<{ text: string }> } };
    expect(JSON.parse(save.result.content[0]?.text ?? "{}")).toMatchObject({ saved: true });

    const list = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 9,
        method: "tools/call",
        params: { name: "list_saved_items", arguments: {} },
      },
      { actor: req(buyerActor), db, instance },
    )) as { result: { content: Array<{ text: string }> } };
    const savedList = JSON.parse(list.result.content[0]?.text ?? "{}") as {
      items: Array<{ publicId: string }>;
    };
    expect(savedList.items.some((item) => item.publicId === createdPublicId)).toBe(true);

    const unsave = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 10,
        method: "tools/call",
        params: { name: "unsave_listing", arguments: { listing: createdPublicId } },
      },
      { actor: req(buyerActor), db, instance },
    )) as { result: { content: Array<{ text: string }> } };
    expect(JSON.parse(unsave.result.content[0]?.text ?? "{}")).toMatchObject({ removed: true });
  });

  it("opens a buyer-seller conversation and exchanges messages", async () => {
    const db = getDb();
    const open = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 11,
        method: "tools/call",
        params: {
          name: "send_message",
          arguments: { listing: createdPublicId, body: "Is this still available?" },
        },
      },
      { actor: req(buyerActor), db, instance },
    )) as { result: { content: Array<{ text: string }> } };
    const sent = JSON.parse(open.result.content[0]?.text ?? "{}") as { conversationId: string };
    expect(sent.conversationId).toBeTruthy();

    const sellerReply = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 12,
        method: "tools/call",
        params: {
          name: "send_message",
          arguments: { conversationId: sent.conversationId, body: "Yes, available." },
        },
      },
      { actor: req(sellerActor), db, instance },
    )) as { result: { content: Array<{ text: string }> } };
    expect(JSON.parse(sellerReply.result.content[0]?.text ?? "{}")).toHaveProperty("message");

    const history = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 13,
        method: "tools/call",
        params: { name: "get_conversation", arguments: { conversationId: sent.conversationId } },
      },
      { actor: req(buyerActor), db, instance },
    )) as { result: { content: Array<{ text: string }> } };
    const thread = JSON.parse(history.result.content[0]?.text ?? "{}") as {
      messages: Array<{ body: string }>;
    };
    expect(thread.messages).toHaveLength(2);
  });

  it("surfaces the admin-only moderation queue and platform KPIs", async () => {
    const db = getDb();
    const queue = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 14,
        method: "tools/call",
        params: { name: "list_moderation_queue", arguments: { limit: 5 } },
      },
      { actor: req(adminActor), db, instance },
    )) as { result: { content: Array<{ text: string }> } };
    const queuePayload = JSON.parse(queue.result.content[0]?.text ?? "{}") as {
      items: Array<{ riskScore: number }>;
    };
    expect(Array.isArray(queuePayload.items)).toBe(true);

    const overview = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 15,
        method: "tools/call",
        params: { name: "platform_overview", arguments: {} },
      },
      { actor: req(adminActor), db, instance },
    )) as { result: { content: Array<{ text: string }> } };
    const kpis = JSON.parse(overview.result.content[0]?.text ?? "{}") as {
      users: { total: number };
      listings: { total: number };
      reports: { open: number };
    };
    expect(kpis.users.total).toBeGreaterThan(0);
    expect(kpis.listings.total).toBeGreaterThan(0);
  });

  it("reads the public status resource and hides admin resources from users", async () => {
    const db = getDb();
    const statusRead = (await server.handle(
      { jsonrpc: "2.0", id: 16, method: "resources/read", params: { uri: "opentrove://status" } },
      { actor: req(buyerActor), db, instance },
    )) as { result: { contents: Array<{ uri: string; text: string }> } };
    expect(statusRead.result.contents[0]?.uri).toBe("opentrove://status");
    const status = JSON.parse(statusRead.result.contents[0]?.text ?? "{}") as { server: string };
    expect(status.server).toBe("opentrove-mcp");

    const denied = (await server.handle(
      {
        jsonrpc: "2.0",
        id: 17,
        method: "resources/read",
        params: { uri: "opentrove://admin/reports" },
      },
      { actor: req(buyerActor), db, instance },
    )) as { error?: { code: number } };
    expect(denied.error?.code).toBe(-32603);
  });
});
