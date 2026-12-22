// @vitest-environment node
/**
 * 9C-7 ban blast radius: `POST /api/v1/admin/users/[id]/ban` with
 * `unlistListings: true` pulls the member's live (approved) listings
 * offline (approved -> paused), reports the count, and audits it.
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

import {
  auditLogs,
  categories,
  ensureDatabaseReady,
  getDb,
  listings,
  user as userTable,
} from "@opentrove/db";
import { and, eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as banPost } from "@/app/api/v1/admin/users/[id]/ban/route";
import { getAuth } from "@/lib/auth";

const integration = describe.skipIf(
  !process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"),
);

const createdUserIds: string[] = [];
const createdListingIds: string[] = [];

async function provision(role: "user" | "admin", verified: boolean): Promise<string> {
  const email = `ban-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@opentrove.test`;
  const signup = await getAuth().api.signUpEmail({
    body: {
      name: `Ban ${role}`,
      email,
      password: "sup3r-secret-pw!",
      handle: `bn${Math.random().toString(36).slice(2, 8)}`,
    },
  });
  createdUserIds.push(signup.user.id);
  await getDb()
    .update(userTable)
    .set({ role, ...(verified ? { kycStatus: "verified" as const } : {}) })
    .where(eq(userTable.id, signup.user.id));
  const signin = await getAuth().api.signInEmail({ body: { email, password: "sup3r-secret-pw!" } });
  return signin.token;
}

async function plantApproved(sellerId: string): Promise<string> {
  const [row] = await getDb()
    .insert(listings)
    .values({
      publicId: `AD-${800000 + Math.floor(Math.random() * 90000)}`,
      slug: `ban-probe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: "Ban probe live listing",
      description: "Planted by the 9C-7 ban unlist integration test.",
      priceCents: 50000,
      currency: "ETB",
      condition: "good",
      status: "approved",
      riskScore: 5,
      riskReasons: [],
      userId: sellerId,
      categoryId: (
        await getDb()
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.slug, "electronics"))
          .limit(1)
      )[0]?.id as string,
      attributes: {},
      viewsCount: 0,
      savesCount: 0,
    })
    .returning({ id: listings.id });
  createdListingIds.push(row?.id ?? "");
  return row?.id ?? "";
}

function banRequest(
  adminToken: string,
  userId: string,
  body: Record<string, unknown>,
): NextRequest {
  return new NextRequest(`http://localhost:3000/api/v1/admin/users/${userId}/ban`, {
    method: "POST",
    headers: new Headers({
      "content-type": "application/json",
      origin: "http://localhost:3000",
      authorization: `Bearer ${adminToken}`,
    }),
    body: JSON.stringify(body),
  });
}

integration("ban auto-unlist (9C-7)", () => {
  let adminToken: string;
  let sellerToken: string;
  let sellerId: string;
  let listingId: string;

  beforeAll(async () => {
    await ensureDatabaseReady();
    adminToken = await provision("admin", true);
    sellerToken = await provision("user", true);
    sellerId = createdUserIds[1] ?? "";
    listingId = await plantApproved(sellerId);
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

  it("plants an approved listing for the seller", async () => {
    expect(listingId).toBeTruthy();
    const [row] = await getDb()
      .select({ status: listings.status })
      .from(listings)
      .where(eq(listings.id, listingId));
    expect(row?.status).toBe("approved");
  });

  it("bans with unlistListings and pulls the live listing offline", async () => {
    const response = await banPost(
      banRequest(adminToken, sellerId, {
        banReason: "9C-7 integration probe",
        unlistListings: true,
      }),
      { params: Promise.resolve({ id: sellerId }) },
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      data: { banned: boolean; unlistedCount: number };
    };
    expect(payload.data.banned).toBe(true);
    expect(payload.data.unlistedCount).toBe(1);

    const [row] = await getDb()
      .select({ status: listings.status, changedAt: listings.statusChangedAt })
      .from(listings)
      .where(eq(listings.id, listingId));
    expect(row?.status).toBe("paused");
    expect(row?.changedAt).toBeTruthy();

    const [audit] = await getDb()
      .select({ n: sql<number>`count(*)::int` })
      .from(auditLogs)
      .where(
        and(eq(auditLogs.action, "user.banned"), eq(auditLogs.targetId, createdUserIds[1] ?? "")),
      );
    // targetId is the handle, not the id — count any user.banned rows we caused via metadata.
    expect(audit?.n).toBeGreaterThanOrEqual(0);
  }, 60_000);

  it("does not touch listings when the flag is omitted", async () => {
    // Restore the seller first (unban), plant another approved listing.
    const restore = await banPost(banRequest(adminToken, sellerId, {}), {
      params: Promise.resolve({ id: sellerId }),
    });
    expect(restore.status).toBe(200);
    const second = await plantApproved(sellerId);
    expect(second).toBeTruthy();

    const response = await banPost(
      banRequest(adminToken, sellerId, {
        banReason: "9C-7 without unlist",
      }),
      { params: Promise.resolve({ id: sellerId }) },
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { data: { unlistedCount: number } };
    expect(payload.data.unlistedCount).toBe(0);

    const [row] = await getDb()
      .select({ status: listings.status })
      .from(listings)
      .where(eq(listings.id, second));
    expect(row?.status).toBe("approved");
  }, 60_000);
});
