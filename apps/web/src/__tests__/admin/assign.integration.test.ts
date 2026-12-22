// @vitest-environment node
/**
 * 9C-5 assignment + SLA: `POST /api/v1/admin/moderation/[id]/assign` and the
 * assignee facet on `GET /api/v1/admin/listings` against the live Neon `dev`
 * branch. Covers assign → audit row → facet visibility, unassign, RBAC, and
 * the non-moderator assignee guard.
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

import { auditLogs, ensureDatabaseReady, getDb, seedUuid, user as userTable } from "@opentrove/db";
import { and, eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as adminListingsGet } from "@/app/api/v1/admin/listings/route";
import { POST as assignPost } from "@/app/api/v1/admin/moderation/[id]/assign/route";
import { POST as listingsPost } from "@/app/api/v1/listings/route";
import { getAuth } from "@/lib/auth";

const integration = describe.skipIf(
  !process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"),
);

const createdUserIds: string[] = [];

interface Provisioned {
  token: string;
  userId: string;
}

async function provision(
  role: "user" | "admin" | "moderator",
  verified = false,
): Promise<Provisioned> {
  const email = `assign-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@opentrove.test`;
  const signup = await getAuth().api.signUpEmail({
    body: {
      name: `Assign ${role}`,
      email,
      password: "sup3r-secret-pw!",
      handle: `as${Math.random().toString(36).slice(2, 8)}`,
    },
  });
  createdUserIds.push(signup.user.id);
  await getDb()
    .update(userTable)
    .set({ role, ...(verified ? { kycStatus: "verified" as const } : {}) })
    .where(eq(userTable.id, signup.user.id));
  const signin = await getAuth().api.signInEmail({ body: { email, password: "sup3r-secret-pw!" } });
  return { token: signin.token, userId: signup.user.id };
}

async function postListing(
  token: string,
): Promise<{ id: string; publicId: string; status: string }> {
  const response = await listingsPost(
    new NextRequest("http://localhost:3000/api/v1/listings", {
      method: "POST",
      headers: new Headers({
        "content-type": "application/json",
        origin: "http://localhost:3000",
        authorization: `Bearer ${token}`,
      }),
      body: JSON.stringify({
        title: `Assigned review laptop ${Math.random().toString(36).slice(2, 8)}`,
        description: "Pending listing created for the 9C-5 assignment integration test.",
        priceCents: 87500,
        categoryId: seedUuid("category:electronics"),
        condition: "good",
        attributes: { brand: "Lenovo" },
      }),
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

function assignRequest(
  adminToken: string,
  listingId: string,
  assigneeId: string | null,
): NextRequest {
  return new NextRequest(`http://localhost:3000/api/v1/admin/moderation/${listingId}/assign`, {
    method: "POST",
    headers: new Headers({
      "content-type": "application/json",
      origin: "http://localhost:3000",
      authorization: `Bearer ${adminToken}`,
    }),
    body: JSON.stringify({ assigneeId }),
  });
}

function listingsRequest(adminToken: string, query: string): NextRequest {
  return new NextRequest(`http://localhost:3000/api/v1/admin/listings?${query}`, {
    method: "GET",
    headers: new Headers({
      origin: "http://localhost:3000",
      authorization: `Bearer ${adminToken}`,
    }),
  });
}

async function auditCountFor(targetId: string, action: string): Promise<number> {
  const [row] = await getDb()
    .select({ n: sql<number>`count(*)::int` })
    .from(auditLogs)
    .where(and(eq(auditLogs.targetId, targetId), eq(auditLogs.action, action)));
  return row?.n ?? 0;
}

integration("moderation assignment (9C-5)", () => {
  let adminA: Provisioned;
  let adminB: Provisioned;
  let moderator: Provisioned;
  let seller: Provisioned;
  let listing: { id: string; publicId: string; status: string };

  beforeAll(async () => {
    await ensureDatabaseReady();
    adminA = await provision("admin", true);
    adminB = await provision("admin", true);
    moderator = await provision("moderator", true);
    seller = await provision("user", false);
    listing = await postListing(seller.token);
  });

  afterAll(async () => {
    for (const id of createdUserIds) {
      await getDb()
        .delete(userTable)
        .where(eq(userTable.id, id))
        .catch(() => undefined);
    }
  });

  it("creates a pending listing to work with", () => {
    expect(listing.status).toBe("pending");
  });

  it("assigns to another moderator, audits the event, and shows it in the `me` facet", async () => {
    const response = await assignPost(
      assignRequest(adminA.token, listing.publicId, moderator.userId),
      {
        params: Promise.resolve({ id: listing.publicId }),
      },
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      data: {
        listing: { assignedToUserId: string | null; statusChangedAt: string };
        assignee: { id: string; handle: string } | null;
        action: "assigned" | "unassigned";
      };
    };
    expect(payload.data.action).toBe("assigned");
    expect(payload.data.assignee?.id).toBe(moderator.userId);
    expect(payload.data.listing.assignedToUserId).toBe(moderator.userId);
    expect(payload.data.listing.statusChangedAt).toBeTruthy();
    expect(await auditCountFor(listing.publicId, "moderation.assigned")).toBeGreaterThanOrEqual(1);

    // Facet: `me` for the moderator contains it, for the other admin does not.
    const mineMod = await adminListingsGet(
      listingsRequest(moderator.token, "assignee=me&pageSize=100"),
      { params: Promise.resolve({}) },
    );
    const mineModBody = (await mineMod.json()) as { data: { items: Array<{ publicId: string }> } };
    expect(mineModBody.data.items.map((row) => row.publicId)).toContain(listing.publicId);

    const mineA = await adminListingsGet(
      listingsRequest(adminA.token, "assignee=me&pageSize=100"),
      { params: Promise.resolve({}) },
    );
    const mineABody = (await mineA.json()) as { data: { items: Array<{ publicId: string }> } };
    expect(mineABody.data.items.map((row) => row.publicId)).not.toContain(listing.publicId);

    // `unassigned` excludes it; `all` includes it.
    const unassigned = await adminListingsGet(
      listingsRequest(adminA.token, "assignee=unassigned&pageSize=100"),
      { params: Promise.resolve({}) },
    );
    const unassignedBody = (await unassigned.json()) as {
      data: { items: Array<{ publicId: string }> };
    };
    expect(unassignedBody.data.items.map((row) => row.publicId)).not.toContain(listing.publicId);
  }, 60_000);

  it("unassigns and audits the unassignment", async () => {
    const response = await assignPost(assignRequest(moderator.token, listing.publicId, null), {
      params: Promise.resolve({ id: listing.publicId }),
    });
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      data: { listing: { assignedToUserId: string | null }; action: string; assignee: unknown };
    };
    expect(payload.data.action).toBe("unassigned");
    expect(payload.data.listing.assignedToUserId).toBeNull();
    expect(payload.data.assignee).toBeNull();
    expect(await auditCountFor(listing.publicId, "moderation.unassigned")).toBeGreaterThanOrEqual(
      1,
    );

    const unassigned = await adminListingsGet(
      listingsRequest(adminA.token, "assignee=unassigned&pageSize=100"),
      { params: Promise.resolve({}) },
    );
    const body = (await unassigned.json()) as { data: { items: Array<{ publicId: string }> } };
    expect(body.data.items.map((row) => row.publicId)).toContain(listing.publicId);
  }, 60_000);

  it("rejects non-moderator assignees and non-admin callers", async () => {
    const badAssignee = await assignPost(
      assignRequest(adminA.token, listing.publicId, seller.userId),
      { params: Promise.resolve({ id: listing.publicId }) },
    );
    expect(badAssignee.status).toBe(400);

    const ghostAssignee = await assignPost(
      assignRequest(adminA.token, listing.publicId, "00000000-0000-0000-0000-000000000000"),
      { params: Promise.resolve({ id: listing.publicId }) },
    );
    expect(ghostAssignee.status).toBe(404);

    const forbidden = await assignPost(
      assignRequest(seller.token, listing.publicId, moderator.userId),
      { params: Promise.resolve({ id: listing.publicId }) },
    );
    expect(forbidden.status).toBe(403);
  }, 60_000);
});
