// @vitest-environment node
/**
 * 9C-6 attribute-impact report: `GET /api/v1/admin/categories/[id]/impact`
 * against the live Neon `dev` branch. Plants listings that store a machine
 * key under the dynamic `attributes` jsonb and asserts the total/active
 * counts, 404 for unknown categories, and RBAC.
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

import { categories, ensureDatabaseReady, getDb, listings, user as userTable } from "@opentrove/db";
import { eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as impactGet } from "@/app/api/v1/admin/categories/[id]/impact/route";
import { getAuth } from "@/lib/auth";

const integration = describe.skipIf(
  !process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"),
);

const createdUserIds: string[] = [];
const createdListingIds: string[] = [];
const TEST_KEY = `probe_${Date.now().toString(36)}`;

async function provision(role: "user" | "admin"): Promise<string> {
  const email = `impact-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@opentrove.test`;
  const signup = await getAuth().api.signUpEmail({
    body: {
      name: `Impact ${role}`,
      email,
      password: "sup3r-secret-pw!",
      handle: `im${Math.random().toString(36).slice(2, 8)}`,
    },
  });
  createdUserIds.push(signup.user.id);
  await getDb()
    .update(userTable)
    .set({ role, kycStatus: "verified" })
    .where(eq(userTable.id, signup.user.id));
  const signin = await getAuth().api.signInEmail({ body: { email, password: "sup3r-secret-pw!" } });
  return signin.token;
}

async function plantListing(
  categoryId: string,
  status: "approved" | "rejected" | "pending",
  withKey: boolean,
): Promise<void> {
  const [seller] = await getDb().select({ id: userTable.id }).from(userTable).limit(1);
  const [row] = await getDb()
    .insert(listings)
    .values({
      publicId: `AD-${900000 + Math.floor(Math.random() * 90000)}`,
      slug: `impact-probe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: "Impact probe listing",
      description: "Planted by the 9C-6 impact integration test.",
      priceCents: 100000,
      currency: "ETB",
      condition: "good",
      status,
      riskScore: 10,
      riskReasons: [],
      userId: seller?.id ?? "",
      categoryId,
      attributes: withKey ? { [TEST_KEY]: "yes" } : {},
      viewsCount: 0,
      savesCount: 0,
    })
    .returning({ id: listings.id });
  if (row) createdListingIds.push(row.id);
}

function impactRequest(adminToken: string, categoryId: string, key: string): NextRequest {
  return new NextRequest(
    `http://localhost:3000/api/v1/admin/categories/${categoryId}/impact?key=${key}`,
    {
      method: "GET",
      headers: new Headers({
        origin: "http://localhost:3000",
        authorization: `Bearer ${adminToken}`,
      }),
    },
  );
}

integration("category attribute impact (9C-6)", () => {
  let adminToken: string;
  let sellerToken: string;
  let categoryId: string;

  beforeAll(async () => {
    await ensureDatabaseReady();
    adminToken = await provision("admin");
    sellerToken = await provision("user");
    const [electronics] = await getDb()
      .select({ id: categories.id, slug: categories.slug })
      .from(categories)
      .where(eq(categories.slug, "electronics"))
      .limit(1);
    categoryId = electronics?.id ?? "";
    // Two active + one rejected listing storing the probe key; one without.
    await plantListing(categoryId, "approved", true);
    await plantListing(categoryId, "pending", true);
    await plantListing(categoryId, "rejected", true);
    await plantListing(categoryId, "approved", false);
  });

  afterAll(async () => {
    for (const id of createdListingIds) {
      await getDb()
        .delete(listings)
        .where(eq(listings.id, id))
        .catch(() => undefined);
    }
    for (const id of createdUserIds) {
      await getDb()
        .delete(userTable)
        .where(eq(userTable.id, id))
        .catch(() => undefined);
    }
  });

  it("counts listings storing the key, split total vs active", async () => {
    const response = await impactGet(impactRequest(adminToken, categoryId, TEST_KEY), {
      params: Promise.resolve({ id: categoryId }),
    });
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      data: {
        categoryId: string;
        categorySlug: string;
        key: string;
        total: number;
        active: number;
      };
    };
    expect(payload.data.key).toBe(TEST_KEY);
    expect(payload.data.categorySlug).toBe("electronics");
    // 3 planted rows store the key (approved + pending + rejected).
    expect(payload.data.total).toBeGreaterThanOrEqual(3);
    // Active excludes the rejected one.
    expect(payload.data.active).toBe(payload.data.total - 1);
  }, 60_000);

  it("returns 404 for unknown categories and 400 for a missing key", async () => {
    const missing = await impactGet(
      impactRequest(adminToken, "00000000-0000-0000-0000-000000000000", TEST_KEY),
      { params: Promise.resolve({ id: "00000000-0000-0000-0000-000000000000" }) },
    );
    expect(missing.status).toBe(404);

    const noKey = new NextRequest(
      `http://localhost:3000/api/v1/admin/categories/${categoryId}/impact`,
      {
        method: "GET",
        headers: new Headers({
          origin: "http://localhost:3000",
          authorization: `Bearer ${adminToken}`,
        }),
      },
    );
    const response = await impactGet(noKey, { params: Promise.resolve({ id: categoryId }) });
    expect(response.status).toBe(400);
  }, 60_000);

  it("requires an admin actor", async () => {
    const response = await impactGet(impactRequest(sellerToken, categoryId, TEST_KEY), {
      params: Promise.resolve({ id: categoryId }),
    });
    expect(response.status).toBe(403);
  }, 60_000);

  it("keeps the planted rows isolated from the deterministic seed", async () => {
    const [row] = await getDb()
      .select({ n: sql<number>`count(*)::int` })
      .from(listings)
      .where(sql`attributes ? ${TEST_KEY}`);
    expect(row?.n).toBeGreaterThanOrEqual(3);
  }, 60_000);
});
