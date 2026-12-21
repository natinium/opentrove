import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import {
  categories,
  db,
  ensureDatabaseReady,
  type Listing,
  listings,
  transactions,
  webhookDeliveries,
  webhooks,
} from "@opentrove/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  announcementsPlugin,
  defineOpenTroveConfig,
  featuredBoostsPlugin,
  type ListingAfterContext,
  type ListingHookContext,
  type ListingHookMutation,
  type OpenTrovePlugin,
  signWebhookPayload,
  trustEnginePlugin,
  webhooksPlugin,
} from "../index";

/**
 * Plugin pipeline integration tests against the Neon `dev` branch:
 * mock plugin hook ordering, endpoint registry, boost ledger rows,
 * real webhook delivery + signature verification, moderation flows,
 * and announcement endpoints / MCP tools.
 */
const integration = describe.skipIf(
  !process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"),
);

interface CapturedDelivery {
  body: string;
  signature: string | undefined;
  event: string | undefined;
}

integration("plugin pipeline", () => {
  let server: Server;
  let webhookUrl = "";
  const deliveries: CapturedDelivery[] = [];

  /** Titles created by this suite; deleted up front so reruns stay deterministic. */
  const FIXTURE_TITLES = [
    "Sony WH-1000XM6 Headphones (Test Fixture)",
    "Kindle Paperwhite Signature Edition",
    "Fujifilm X100VI Silver Fixture",
    "Anker Soundcore Liberty 4 Fixture",
  ];

  beforeAll(async () => {
    await ensureDatabaseReady(db);
    await db
      .delete(listings)
      .where(
        and(inArray(listings.title, FIXTURE_TITLES), sql`${listings.publicId} ~ '^AD-[0-9]{5}$'`),
      );

    // Point WH-101 at a local receiver so deliveries are observable.
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk: Buffer) => {
        body += chunk.toString("utf8");
      });
      req.on("end", () => {
        const signature = req.headers["x-opentrove-signature"];
        const event = req.headers["x-opentrove-event"];
        deliveries.push({
          body,
          signature: Array.isArray(signature) ? signature[0] : signature,
          event: Array.isArray(event) ? event[0] : event,
        });
        res.writeHead(200, { "content-type": "application/json" });
        res.end('{"ok":true}');
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (address && typeof address === "object") {
      webhookUrl = `http://127.0.0.1:${address.port}/hooks`;
    }
    await db.update(webhooks).set({ url: webhookUrl }).where(eq(webhooks.publicId, "WH-101"));
    await db.update(webhooks).set({ url: webhookUrl }).where(eq(webhooks.publicId, "WH-102"));
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  function buildInstance(extraPlugins: OpenTrovePlugin[] = []) {
    return defineOpenTroveConfig({
      db,
      brand: {
        name: "OpenTrove",
        tagline: "pipeline test",
        defaultCurrency: "USD",
        supportedCurrencies: ["USD", "ETB", "EUR", "GBP"],
      },
      plugins: [
        trustEnginePlugin(),
        featuredBoostsPlugin(),
        announcementsPlugin(),
        webhooksPlugin({ signingAlgorithm: "hmac-sha256", timeoutMs: 2500 }),
        ...extraPlugins,
      ],
    });
  }

  async function categoryIdBySlug(slug: string): Promise<string> {
    const [row] = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
    if (!row) throw new Error(`Category ${slug} missing`);
    return row.id;
  }

  it("runs a custom mock plugin's hooks in order and registers its endpoint", async () => {
    const calls: string[] = [];
    const mockPlugin: OpenTrovePlugin = {
      id: "test-mock-plugin",
      name: "Mock",
      version: "0.0.1",
      hooks: {
        async beforeListingCreate(_ctx: ListingHookContext): Promise<ListingHookMutation> {
          calls.push("before");
          return { patch: { riskReasons: ["mock:noted"] } };
        },
        async afterListingCreate(_ctx: ListingAfterContext): Promise<void> {
          calls.push("after");
        },
      },
      endpoints: {
        "/health": {
          method: "GET",
          path: "/health",
          summary: "Mock health",
          async handler() {
            return { status: 200, json: { ok: true } };
          },
        },
      },
    };

    const instance = buildInstance([mockPlugin]);
    expect(instance.plugins.get("test-mock-plugin")).toBeDefined();
    expect(instance.plugins.size).toBe(5);

    const electronics = await categoryIdBySlug("electronics");
    const result = await instance.services.listings.create(
      {
        title: "Sony WH-1000XM6 Headphones (Test Fixture)",
        description:
          "Sony WH-1000XM6 wireless headphones with hybrid noise cancelling, includes the hard case and both cables.",
        priceCents: 32900,
        categoryId: electronics,
        condition: "good",
        attributes: { brand: "Sony", warranty: "None" },
      },
      { sellerId: "usr_soren_lindqvist" },
    );

    expect(calls).toEqual(["before", "after"]);
    // The mock's patch merges with the trust engine's decisions.
    expect(result.listing.riskReasons).toContain("mock:noted");
    expect(result.hooksRun).toContain("beforeListingCreate");

    const endpointList = instance.endpoints.list();
    const mockEndpoint = endpointList.find(
      (e) => e.pluginId === "test-mock-plugin" && e.path === "/health",
    );
    expect(mockEndpoint).toBeDefined();

    const response = await instance.endpoints.invoke("test-mock-plugin", "GET", "/health");
    expect(response.status).toBe(200);
    expect(response.json).toEqual({ ok: true });
  });

  it("verifies HMAC-SHA256 signatures on a real webhook delivery", async () => {
    const instance = buildInstance();
    const electronics = await categoryIdBySlug("electronics");
    const [whRow] = await db
      .select()
      .from(webhooks)
      .where(eq(webhooks.publicId, "WH-101"))
      .limit(1);
    if (!whRow) throw new Error("WH-101 missing");

    await instance.services.listings.create(
      {
        title: "Kindle Paperwhite Signature Edition",
        description:
          "Kindle Paperwhite Signature Edition, 32GB, wireless charging, adjustable warm light, in perfect shape.",
        priceCents: 15900,
        categoryId: electronics,
        condition: "like_new",
        attributes: { brand: "Amazon", warranty: "None" },
      },
      { sellerId: "usr_soren_lindqvist" },
    );

    const delivery = deliveries.find((d) => d.body.includes("listing.created"));
    expect(delivery).toBeDefined();
    if (!delivery) {
      return;
    }
    expect(delivery.event).toBe("listing.created");

    const expectedSignature = signWebhookPayload(whRow.secret, delivery.body);
    expect(delivery.signature).toBe(expectedSignature);

    const payload = JSON.parse(delivery.body);
    expect(payload.event).toBe("listing.created");
    expect(payload.id).toMatch(/[0-9a-f-]{36}/);
    expect(payload.data.listing.publicId).toMatch(/^AD-/);

    const [after] = await db
      .select({ deliveriesCount: webhooks.deliveriesCount })
      .from(webhooks)
      .where(eq(webhooks.publicId, "WH-101"))
      .limit(1);
    expect(after?.deliveriesCount).toBeGreaterThanOrEqual(1);
  });

  it("records a successful webhook_deliveries ledger row for every dispatch", async () => {
    const [whRow] = await db
      .select()
      .from(webhooks)
      .where(eq(webhooks.publicId, "WH-101"))
      .limit(1);
    if (!whRow) throw new Error("WH-101 missing");

    const rows = await db
      .select()
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.webhookId, whRow.id))
      .orderBy(sql`${webhookDeliveries.createdAt} desc`)
      .limit(10);

    const listingCreated = rows.find(
      (row) => row.event === "listing.created" && row.ok && row.statusCode === 200,
    );
    expect(listingCreated).toBeDefined();
    expect(listingCreated?.attempt).toBe(1);
    expect(listingCreated?.latencyMs).toBeGreaterThanOrEqual(0);
    const payload = listingCreated?.requestPayload as { event?: string; data?: unknown };
    expect(payload?.event).toBe("listing.created");
    expect(payload?.data).toBeDefined();
  });

  it("records a failed ledger row (HTTP 500 subscriber) with ok=false", async () => {
    // Point WH-101 (subscribed to listing.created) at a failing endpoint,
    // dispatch a real listing creation, then restore the working receiver.
    const failing = createServer((_req, res) => {
      res.writeHead(500, { "content-type": "application/json" });
      res.end('{"error":"internal subscriber failure"}');
    });
    await new Promise<void>((resolve) => failing.listen(0, "127.0.0.1", resolve));
    const address = failing.address();
    const failingUrl =
      address && typeof address === "object" ? `http://127.0.0.1:${address.port}/fail` : "";

    try {
      await db.update(webhooks).set({ url: failingUrl }).where(eq(webhooks.publicId, "WH-101"));

      const instance = buildInstance();
      const electronics = await categoryIdBySlug("electronics");
      await instance.services.listings.create(
        {
          title: "Fujifilm X100VI Silver Fixture",
          description:
            "Fujifilm X100VI in classic silver with the original leather strap and two batteries.",
          priceCents: 159900,
          categoryId: electronics,
          condition: "like_new",
          attributes: { brand: "Fujifilm", warranty: "None" },
        },
        { sellerId: "usr_soren_lindqvist" },
      );

      const [whRow] = await db
        .select()
        .from(webhooks)
        .where(eq(webhooks.publicId, "WH-101"))
        .limit(1);
      const rows = await db
        .select()
        .from(webhookDeliveries)
        .where(
          and(eq(webhookDeliveries.webhookId, whRow?.id ?? ""), eq(webhookDeliveries.ok, false)),
        )
        .orderBy(sql`${webhookDeliveries.createdAt} desc`)
        .limit(3);
      const failure = rows.find((row) => row.statusCode === 500);
      expect(failure).toBeDefined();
      expect(failure?.errorText).toContain("HTTP 500");
    } finally {
      await db.update(webhooks).set({ url: webhookUrl }).where(eq(webhooks.publicId, "WH-101"));
      await new Promise<void>((resolve) => failing.close(() => resolve()));
      await db
        .delete(listings)
        .where(
          and(
            eq(listings.title, "Fujifilm X100VI Silver Fixture"),
            sql`${listings.publicId} ~ '^AD-[0-9]{5}$'`,
          ),
        );
    }
  });

  it("restarts the SLA clock (statusChangedAt) on moderation decisions", async () => {
    const instance = buildInstance();
    const electronics = await categoryIdBySlug("electronics");
    const created = await instance.services.listings.create(
      {
        title: "Anker Soundcore Liberty 4 Fixture",
        description:
          "Anker Soundcore Liberty 4 earbuds with the charging case, barely used and fully boxed.",
        priceCents: 8900,
        categoryId: electronics,
        condition: "good",
        attributes: { brand: "Anker" },
      },
      { sellerId: "usr_soren_lindqvist" },
    );

    try {
      const inserted = created.listing;
      // Creation starts the clock.
      expect(inserted.statusChangedAt.getTime()).toBeGreaterThan(Date.now() - 60_000);

      // Backdate the clock, then decide — the decision must restart it.
      const backdated = new Date(Date.now() - 3 * 86_400_000);
      await db
        .update(listings)
        .set({ statusChangedAt: backdated })
        .where(eq(listings.id, inserted.id));

      const decided = await instance.services.moderation.decide({
        listingId: inserted.id,
        action: "approve",
        moderatorId: "usr_admin",
      });
      expect(decided.listing.status).toBe("approved");
      expect(decided.listing.statusChangedAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
    } finally {
      await db
        .delete(listings)
        .where(
          and(
            eq(listings.title, "Anker Soundcore Liberty 4 Fixture"),
            sql`${listings.publicId} ~ '^AD-[0-9]{5}$'`,
          ),
        );
    }
  });

  it("records a boost ledger row inside a transaction and delivers boost.paid", async () => {
    const instance = buildInstance();
    const [iphone] = await db
      .select()
      .from(listings)
      .where(eq(listings.publicId, "AD-4816"))
      .limit(1);
    if (!iphone) throw new Error("AD-4816 missing");

    const boostResult = await instance.endpoints.invoke(
      "opentrove-featured-boosts",
      "POST",
      "/boost",
      {
        body: { listingId: iphone.id, tier: "featured" },
        role: "user",
        actorId: "usr_marcus_chen",
      },
    );
    expect(boostResult.status).toBe(200);
    const json = boostResult.json as { feeCents: number; tier: string };
    expect(json.tier).toBe("featured");
    expect(json.feeCents).toBe(900); // electronics featuredFeeCents

    const [updated] = await db
      .select()
      .from(listings)
      .where(eq(listings.publicId, "AD-4816"))
      .limit(1);
    expect(updated?.featured).toBe(true);
    expect(updated?.featuredTier).toBe("featured");
    expect(updated?.featuredUntil).not.toBeNull();

    const [ledger] = await db
      .select()
      .from(transactions)
      .where(eq(transactions.listingId, iphone.id))
      .orderBy(transactions.createdAt)
      .limit(1);
    expect(ledger).toBeDefined();
    expect(ledger?.status).toBe("paid");

    const boostDelivery = deliveries.find((d) => d.body.includes("boost.paid"));
    expect(boostDelivery).toBeDefined();
    if (boostDelivery) {
      const [whRow] = await db
        .select({ secret: webhooks.secret })
        .from(webhooks)
        .where(eq(webhooks.publicId, "WH-101"))
        .limit(1);
      const secret = whRow?.secret ?? "";
      const expected = createHmac("sha256", secret).update(boostDelivery.body).digest("hex");
      expect(boostDelivery.signature).toBe(`sha256=${expected}`);
    }
  });

  it("requires the admin role on adminOnly endpoints and MCP tools", async () => {
    const instance = buildInstance();

    await expect(
      instance.endpoints.invoke("opentrove-webhooks", "POST", "/ping", { body: {}, role: "user" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      instance.mcpTools.invoke("publish_announcement", { text: "nope" }, { role: "user" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const ping = await instance.endpoints.invoke("opentrove-webhooks", "POST", "/ping", {
      body: { secret: "opentrove-webhook-ping-secret" },
      role: "admin",
    });
    expect(ping.status).toBe(200);
    const pingJson = ping.json as { signature: string; algorithm: string; delivered?: boolean };
    expect(pingJson.algorithm).toBe("hmac-sha256");
    expect(pingJson.signature).toMatch(/^sha256=[0-9a-f]{64}$/);
  });

  it("publishes announcements through endpoints and MCP tools", async () => {
    const instance = buildInstance();

    const current = await instance.endpoints.invoke("opentrove-announcements", "GET", "/current");
    expect(current.status).toBe(200);

    const published = await instance.endpoints.invoke(
      "opentrove-announcements",
      "POST",
      "/publish",
      {
        body: { text: "Phase 2 plugin pipeline is live.", variant: "royal" },
        role: "admin",
        actorId: "usr_opentrove_admin",
      },
    );
    expect(published.status).toBe(201);

    const viaMcp = await instance.mcpTools.invoke(
      "publish_announcement",
      { text: "MCP agents can announce too." },
      { role: "admin", actorId: "usr_opentrove_admin" },
    );
    expect(viaMcp).toMatchObject({ text: "MCP agents can announce too." });

    const fresh = await instance.endpoints.invoke("opentrove-announcements", "GET", "/current");
    const freshJson = fresh.json as { announcement: { text: string } | null };
    expect(freshJson.announcement?.text).toBe("MCP agents can announce too.");
  });

  it("runs the moderation decision flow with audit logging and webhooks", async () => {
    const instance = buildInstance();
    const [scam] = await db
      .select()
      .from(listings)
      .where(eq(listings.publicId, "AD-4777"))
      .limit(1);
    if (!scam) throw new Error("AD-4777 missing");

    const decision = await instance.services.moderation.decide({
      listingId: scam.id,
      action: "reject",
      moderatorId: "usr_opentrove_admin",
      note: "Confirmed scam pattern.",
    });
    expect(decision.listing.status).toBe("rejected");
    expect(decision.auditPublicId).toMatch(/^AUD-/);

    const moderationDelivery = deliveries.find((d) => d.body.includes("listing.moderated"));
    expect(moderationDelivery).toBeDefined();

    // File a report and confirm report.created dispatch.
    const report = await instance.services.moderation.submitReport({
      listingId: scam.id,
      reporterId: "usr_marcus_chen",
      reason: "Still soliciting wire transfers",
      details: "Follow-up: seller keeps relisting.",
      severity: "high",
    });
    expect(report.publicId).toMatch(/^RPT-/);
    const reportDelivery = deliveries.find((d) => d.body.includes("report.created"));
    expect(reportDelivery).toBeDefined();
  });

  it("exposes the open moderation queue sorted by risk score", async () => {
    const instance = buildInstance();
    const queue: Listing[] = await instance.services.moderation.openQueue(5);
    expect(queue.length).toBeGreaterThan(0);
    const scores = queue.map((l) => l.riskScore);
    expect(scores).toEqual([...scores].sort((a, b) => a - b));
  });

  it("supports the in-memory storage provider as the dev fallback", async () => {
    const instance = buildInstance();
    const upload = await instance.storage.upload({
      key: "listings/ad-99999/01.jpg",
      data: "fake-bytes",
      contentType: "image/jpeg",
    });
    expect(upload.url).toBe("memory://opentrove/listings/ad-99999/01.jpg");
    const token = await instance.storage.createClientToken({ keyPrefix: "listings" });
    expect(token.token).toMatch(/^mem-token:/);
    await instance.storage.delete({ key: "listings/ad-99999/01.jpg" });
  });
});
