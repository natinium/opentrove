// @vitest-environment node
/**
 * Phase 3 REST API v1 + `@opentrove/client` SDK integration tests against
 * the live Neon `dev` branch. The SDK's `fetch` is routed through an
 * in-process adapter that dispatches to the real Next.js route handlers
 * (full middleware chain: auth, rate limits, validation, plugin pipeline),
 * so every call is a true end-to-end pass without binding a port.
 *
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

import { createOpenTroveClient } from "@opentrove/client";
import { auditLogs, getDb, seedUuid, user as userTable } from "@opentrove/db";
import { eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as decidePost } from "@/app/api/v1/admin/moderation/[id]/decide/route";
import { POST as bulkPost } from "@/app/api/v1/admin/moderation/bulk/route";
import { GET as healthGet } from "@/app/api/v1/health/route";
import { GET as listingsGet, POST as listingsPost } from "@/app/api/v1/listings/route";
import {
  GET as preferencesGet,
  PATCH as preferencesPatch,
} from "@/app/api/v1/me/preferences/route";
import { POST as uploadTokenPost } from "@/app/api/v1/uploads/token/route";
import { getAuth } from "@/lib/auth";

type Handler = (
  request: NextRequest,
  context?: { params: Promise<Record<string, string>> },
) => Promise<Response>;

interface RouteEntry {
  pattern: RegExp;
  paramNames: string[];
  handlers: Partial<Record<string, Handler>>;
}

function route(pattern: string, handlers: Partial<Record<string, Handler>>): RouteEntry {
  const paramNames: string[] = [];
  const segments = pattern.split("/").map((segment) => {
    const param = /^\{(\w+)\}$/.exec(segment);
    if (param) {
      paramNames.push(param[1] ?? "");
      return "([^/]+)";
    }
    return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
  return {
    pattern: new RegExp(`^${segments.join("/")}$`),
    paramNames,
    handlers,
  };
}

const ROUTES: RouteEntry[] = [
  route("/api/v1/health", { GET: healthGet as Handler }),
  route("/api/v1/listings", { GET: listingsGet as Handler, POST: listingsPost as Handler }),
  route("/api/v1/me/preferences", {
    GET: preferencesGet as Handler,
    PATCH: preferencesPatch as Handler,
  }),
  route("/api/v1/admin/moderation/{id}/decide", { POST: decidePost as Handler }),
  route("/api/v1/admin/moderation/bulk", { POST: bulkPost as Handler }),
  route("/api/v1/uploads/token", { POST: uploadTokenPost as Handler }),
];

/** In-process fetch adapter mapping SDK calls onto real route handlers. */
async function handlerFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(
    typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
  );
  const method = (init?.method ?? "GET").toUpperCase();
  for (const entry of ROUTES) {
    const match = entry.pattern.exec(url.pathname);
    const handler = entry.handlers[method];
    if (!match || !handler) continue;
    const params: Record<string, string> = {};
    entry.paramNames.forEach((name, index) => {
      params[name] = decodeURIComponent(match[index + 1] ?? "");
    });
    const request = new NextRequest(url, {
      method,
      headers: new Headers(init?.headers),
      ...(init?.body !== undefined ? { body: init.body } : {}),
      ...(init?.signal ? { signal: init.signal } : {}),
      ...(init?.credentials ? { credentials: init.credentials } : {}),
      ...(init?.cache ? { cache: init.cache } : {}),
    });
    return handler(request, { params: Promise.resolve(params) });
  }
  throw new Error(`[test-adapter] no route registered for ${method} ${url.pathname}`);
}

const integration = describe.skipIf(
  !process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"),
);

const createdUserIds: string[] = [];

async function provisionUser(role: "user" | "admin", verified: boolean) {
  const email = `${role}-${verified ? "v" : "u"}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@opentrove.test`;
  const handle = `t${Math.random().toString(36).slice(2, 8)}`;
  const signup = await getAuth().api.signUpEmail({
    body: { name: `Test ${role}`, email, password: "sup3r-secret-pw!", handle },
  });
  createdUserIds.push(signup.user.id);
  await getDb()
    .update(userTable)
    .set({ role, ...(verified ? { kycStatus: "verified" as const } : {}) })
    .where(eq(userTable.id, signup.user.id));
  const signin = await getAuth().api.signInEmail({
    body: { email, password: "sup3r-secret-pw!" },
  });
  return { userId: signup.user.id, token: signin.token };
}

async function auditCountFor(targetId: string): Promise<number> {
  const rows = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(auditLogs)
    .where(eq(auditLogs.targetId, targetId));
  return Number(rows[0]?.n ?? 0);
}

integration("api v1 + sdk integration", () => {
  let buyerId: string;
  let buyerClient: ReturnType<typeof createOpenTroveClient>;
  let adminClient: ReturnType<typeof createOpenTroveClient>;
  let anonClient: ReturnType<typeof createOpenTroveClient>;

  beforeAll(async () => {
    const buyer = await provisionUser("user", true);
    const admin = await provisionUser("admin", true);
    buyerId = buyer.userId;
    buyerClient = createOpenTroveClient({
      baseUrl: "http://localhost:3000",
      bearerToken: buyer.token,
      fetch: handlerFetch,
    });
    adminClient = createOpenTroveClient({
      baseUrl: "http://localhost:3000",
      bearerToken: admin.token,
      fetch: handlerFetch,
    });
    anonClient = createOpenTroveClient({
      baseUrl: "http://localhost:3000",
      fetch: handlerFetch,
    });
  });

  afterAll(async () => {
    for (const id of createdUserIds) {
      await getDb().delete(userTable).where(eq(userTable.id, id));
    }
  });

  it("reports health with the Postgres version and pg_trgm", async () => {
    const data = (await anonClient.request("GET", "/health")) as {
      status: string;
      version: string;
      pgTrgm: boolean;
    };
    expect(data.status).toBe("ok");
    expect(data.version).toContain("PostgreSQL");
    expect(data.pgTrgm).toBe(true);
  });

  it("recovers the seeded MacBook through the pg_trgm fuzzy fallback", async () => {
    const result = await buyerClient.listings.searchPage({ q: "Makbook" });
    expect(result.items.length).toBeGreaterThanOrEqual(1);
    expect(result.items.map((item) => item.publicId)).toContain("AD-4821");
  });

  it("paginates storefront search with cursor metadata (no overlaps)", async () => {
    const pageOne = await buyerClient.listings.searchPage({ limit: 3, sort: "newest" });
    expect(pageOne.items.length).toBeGreaterThan(0);
    const cursor = pageOne.meta?.nextCursor;
    if (!cursor) return;
    const pageTwo = await buyerClient.listings.searchPage({
      limit: 3,
      sort: "newest",
      cursor,
    });
    const pageOneIds = new Set(pageOne.items.map((item) => item.id));
    for (const item of pageTwo.items) {
      expect(pageOneIds.has(item.id)).toBe(false);
    }
  });

  it("creates, trust-scores, and approves a listing for a verified seller", async () => {
    const data = await buyerClient.listings.create({
      title: "Sennheiser HD 660S2 reference headphones",
      description:
        "Open-back reference headphones in mint condition, includes the original cable and case.",
      priceCents: 49900,
      categoryId: seedUuid("category:electronics"),
      condition: "like_new",
      attributes: { brand: "Sennheiser" },
    });
    const listing = data.listing as { status: string; riskScore: number; userId: string };
    expect(listing.status).toBe("approved");
    expect(listing.riskScore).toBeGreaterThanOrEqual(85);
    expect(listing.userId).toBe(buyerId);
  });

  it("persists preference updates and reads them back identically", async () => {
    const updated = await buyerClient.me.updatePreferences({
      preferredCurrency: "ETB",
      searchRadiusKm: 50,
      compactCards: true,
    });
    expect(updated.preferredCurrency).toBe("ETB");
    expect(updated.searchRadiusKm).toBe(50);
    expect(updated.compactCards).toBe(true);

    const readBack = await buyerClient.me.getPreferences();
    expect(readBack.preferredCurrency).toBe("ETB");
    expect(readBack.searchRadiusKm).toBe(50);
    expect(readBack.compactCards).toBe(true);
  });

  it("lets the admin decide and bulk-moderate pending listings with audit trails", {
    timeout: 60_000,
  }, async () => {
    // A listing from an unverified seller routes to `pending`.
    const unverified = await provisionUser("user", false);
    const unverifiedClient = createOpenTroveClient({
      baseUrl: "http://localhost:3000",
      bearerToken: unverified.token,
      fetch: handlerFetch,
    });
    const created = await unverifiedClient.listings.create({
      title: "Canon RF 85mm f/1.2 portrait lens",
      description:
        "Sharp portrait lens with a near-new body, caps included. Selling because I switched systems.",
      priceCents: 89900,
      categoryId: seedUuid("category:cameras"),
      condition: "like_new",
      attributes: { sensor: "full-frame", mount: "RF" },
    });
    const pending = created.listing as { id: string; publicId: string; status: string };
    expect(pending.status).toBe("pending");

    const auditsBefore = await auditCountFor(pending.publicId);
    const single = await adminClient.admin.decideModeration(pending.id, {
      action: "approve",
      note: "looks legitimate",
    });
    expect(single.listing.status).toBe("approved");
    const auditsAfterSingle = await auditCountFor(pending.publicId);
    expect(auditsAfterSingle).toBeGreaterThan(auditsBefore);

    const bulkTarget = await unverifiedClient.listings.create({
      title: "Marantz PM7000N integrated amplifier",
      description:
        "Network integrated amplifier in excellent shape, remote and original packaging included.",
      priceCents: 74900,
      categoryId: seedUuid("category:electronics"),
      condition: "good",
      attributes: { brand: "Marantz" },
    });
    const bulkPending = bulkTarget.listing as { id: string; publicId: string; status: string };
    expect(bulkPending.status).toBe("pending");

    const bulk = await adminClient.admin.bulkModeration([
      { listingId: bulkPending.id, action: "reject", note: "test rejection" },
    ]);
    expect(bulk.applied).toBeGreaterThanOrEqual(1);
    expect(await auditCountFor(bulkPending.publicId)).toBeGreaterThan(0);
  });

  it("rejects unauthenticated upload token requests with 401", async () => {
    await expect(
      anonClient.request("POST", "/uploads/token", {
        body: { contentType: "image/png" },
      }),
    ).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" });
  });

  it("rejects invalid MIME types and oversized declarations", async () => {
    await expect(
      buyerClient.request("POST", "/uploads/token", {
        body: { contentType: "text/plain" },
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });

    await expect(
      buyerClient.request("POST", "/uploads/token", {
        body: { contentType: "image/png", sizeBytes: 5 * 1024 * 1024 },
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
  });
});
