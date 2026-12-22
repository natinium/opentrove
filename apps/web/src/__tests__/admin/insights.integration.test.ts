// @vitest-environment node
/**
 * 9C-4 duplicate-detection insights: `GET /api/v1/admin/listings/similar`
 * against the live Neon `dev` branch. Plants a same-seller near-duplicate
 * cluster plus an unrelated listing, then asserts the report contract:
 * self exclusion, similarity ordering, same-seller flags, seller audit
 * counts, and the category median price context.
 *
 * Skips cleanly in CI (no DATABASE_URL).
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

for (const file of [".env.local", ".env"]) {
  const envUrl = new URL(`../../../../../${file}`, import.meta.url);
  if (existsSync(envUrl)) {
    config({ path: fileURLToPath(envUrl), override: true });
  }
}

import { ensureDatabaseReady, getDb, seedUuid, user as userTable } from "@opentrove/db";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as similarGet } from "@/app/api/v1/admin/listings/similar/route";
import { POST as listingsPost } from "@/app/api/v1/listings/route";
import { getAuth } from "@/lib/auth";

const integration = describe.skipIf(
  !process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"),
);

const createdUserIds: string[] = [];

async function provisionSeller(): Promise<{ token: string; userId: string }> {
  const email = `similar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@opentrove.test`;
  const handle = `sim${Math.random().toString(36).slice(2, 8)}`;
  const signup = await getAuth().api.signUpEmail({
    body: { name: "Dup Seller", email, password: "sup3r-secret-pw!", handle },
  });
  createdUserIds.push(signup.user.id);
  // Unverified seller (default) -> listings route to `pending`.
  const signin = await getAuth().api.signInEmail({
    body: { email, password: "sup3r-secret-pw!" },
  });
  return { token: signin.token, userId: signup.user.id };
}

async function provisionAdmin(): Promise<string> {
  const email = `similar-admin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@opentrove.test`;
  const signup = await getAuth().api.signUpEmail({
    body: {
      name: "Dup Admin",
      email,
      password: "sup3r-secret-pw!",
      handle: `sa${Math.random().toString(36).slice(2, 8)}`,
    },
  });
  createdUserIds.push(signup.user.id);
  await getDb()
    .update(userTable)
    .set({ role: "admin", kycStatus: "verified" })
    .where(eq(userTable.id, signup.user.id));
  const signin = await getAuth().api.signInEmail({
    body: { email, password: "sup3r-secret-pw!" },
  });
  return signin.token;
}

async function postListing(
  token: string,
  body: Record<string, unknown>,
): Promise<{
  id: string;
  publicId: string;
  status: string;
}> {
  const response = await listingsPost(
    new NextRequest("http://localhost:3000/api/v1/listings", {
      method: "POST",
      headers: new Headers({
        "content-type": "application/json",
        origin: "http://localhost:3000",
        authorization: `Bearer ${token}`,
      }),
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({}) },
  );
  const payload = (await response.json()) as { data?: { listing?: Record<string, string> } };
  const listing = (payload.data ?? (payload as unknown as { listing: Record<string, string> }))
    .listing;
  return {
    id: String(listing?.id ?? ""),
    publicId: String(listing?.publicId ?? ""),
    status: String(listing?.status ?? ""),
  };
}

function similarRequest(adminToken: string, id: string, threshold?: number): NextRequest {
  const query = new URLSearchParams({ id });
  if (threshold !== undefined) query.set("threshold", String(threshold));
  return new NextRequest(
    `http://localhost:3000/api/v1/admin/listings/similar?${query.toString()}`,
    {
      method: "GET",
      headers: new Headers({
        origin: "http://localhost:3000",
        authorization: `Bearer ${adminToken}`,
      }),
    },
  );
}

integration("admin listing similarity insights (9C-4)", () => {
  let adminToken: string;
  let seller: { token: string; userId: string };
  let twinA: { id: string; publicId: string; status: string };
  let twinB: { id: string; publicId: string; status: string };
  let unrelated: { id: string; publicId: string; status: string };

  beforeAll(async () => {
    await ensureDatabaseReady();
    adminToken = await provisionAdmin();
    seller = await provisionSeller();
    const title = `Dell XPS 15 9530 i7 RTX 4050 ${Date.now().toString(36)}`;
    twinA = await postListing(seller.token, {
      title,
      description: "Business-class laptop, 32GB RAM, 1TB NVMe, fingerprint reader.",
      priceCents: 245000,
      categoryId: seedUuid("category:electronics"),
      condition: "like_new",
      attributes: { brand: "Dell" },
    });
    // Near-duplicate title (same seller): pg_trgm similarity well above 0.55.
    twinB = await postListing(seller.token, {
      title: `${title} (2nd unit)`,
      description: "Second identical unit from the same office refresh batch.",
      priceCents: 249000,
      categoryId: seedUuid("category:electronics"),
      condition: "like_new",
      attributes: { brand: "Dell" },
    });
    unrelated = await postListing(seller.token, {
      title: "Handwoven Habesha kemis dress, cotton, brand new",
      description: "Traditional dress, handwoven fabric, fits M/L.",
      priceCents: 45000,
      categoryId: seedUuid("category:electronics"),
      condition: "brand_new",
      attributes: { brand: "Handmade" },
    });
  });

  afterAll(async () => {
    for (const id of createdUserIds) {
      await getDb()
        .delete(userTable)
        .where(eq(userTable.id, id))
        .catch(() => undefined);
    }
  });

  it("routes twin listings from an unverified seller to pending", () => {
    expect(twinA.status).toBe("pending");
    expect(twinB.status).toBe("pending");
    expect(unrelated.status).toBe("pending");
  });

  it("returns the similarity report with self excluded and the twin flagged", async () => {
    const response = await similarGet(similarRequest(adminToken, twinA.publicId), {
      params: Promise.resolve({}),
    });
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      data: {
        listing: { publicId: string };
        matches: Array<{
          publicId: string;
          similarity: number;
          sameSeller: boolean;
          sellerAuditCount: number;
        }>;
        clusterSize: number;
        threshold: number;
        priceContext: { categoryMedianCents: number; deltaPct: number; direction: string } | null;
      };
    };
    const report = payload.data;
    expect(report.listing.publicId).toBe(twinA.publicId);
    expect(report.threshold).toBe(0.55);
    // Self is never its own match; the near-duplicate twin is.
    const matchIds = report.matches.map((match) => match.publicId);
    expect(matchIds).not.toContain(twinA.publicId);
    expect(matchIds).toContain(twinB.publicId);
    expect(matchIds).not.toContain(unrelated.publicId);
    const twin = report.matches.find((match) => match.publicId === twinB.publicId);
    expect(twin?.similarity).toBeGreaterThanOrEqual(55);
    expect(twin?.sameSeller).toBe(true);
    expect(twin?.sellerAuditCount).toBeGreaterThanOrEqual(0);
    expect(report.clusterSize).toBe(report.matches.length);
    // Matches come back strongest-first.
    const similarities = report.matches.map((match) => match.similarity);
    expect([...similarities].sort((a, b) => b - a)).toEqual(similarities);
    // The electronics category has seeded active listings -> price context.
    expect(report.priceContext).not.toBeNull();
    expect(report.priceContext?.categoryMedianCents).toBeGreaterThan(0);
  }, 60_000);

  it("honors a stricter ?threshold and rejects invalid ranges", async () => {
    const strict = await similarGet(similarRequest(adminToken, twinA.publicId, 0.99), {
      params: Promise.resolve({}),
    });
    const strictPayload = (await strict.json()) as {
      data: { matches: unknown[]; threshold: number };
    };
    expect(strictPayload.data.threshold).toBe(0.99);
    expect(strictPayload.data.matches.length).toBe(0);

    const invalid = await similarGet(similarRequest(adminToken, twinA.publicId, 9), {
      params: Promise.resolve({}),
    });
    expect(invalid.status).toBe(400);
  }, 60_000);

  it("requires an admin actor", async () => {
    const response = await similarGet(similarRequest(seller.token, twinA.publicId), {
      params: Promise.resolve({}),
    });
    expect(response.status).toBe(403);
  }, 60_000);
});
