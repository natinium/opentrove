import { describe, expect, it } from "vitest";

import { DB_HEALTH_STATUS, listings, schema, seedUuid, user, webhooks } from "../index";

describe("@opentrove/db", () => {
  it("exports the database health vocabulary", () => {
    expect(DB_HEALTH_STATUS.healthy).toBe("healthy");
    expect(DB_HEALTH_STATUS.degraded).toBe("degraded");
    expect(DB_HEALTH_STATUS.offline).toBe("offline");
  });

  it("assembles the full Drizzle schema for the relational query API", () => {
    expect(schema.user).toBeDefined();
    expect(schema.listings).toBeDefined();
    expect(schema.conversations).toBeDefined();
    expect(schema.platformSettings).toBeDefined();
    expect(schema.listingsRelations).toBeDefined();
  });

  it("maps Better Auth + OpenTrove columns to snake_case", () => {
    const userColumns = Object.keys(user);
    expect(userColumns).toContain("emailVerified");
    expect(userColumns).toContain("kycStatus");

    const listingColumns = Object.keys(listings);
    expect(listingColumns).toContain("searchVector");
    expect(listingColumns).toContain("riskScore");

    const webhookColumns = Object.keys(webhooks);
    expect(webhookColumns).toContain("deliveriesCount");
  });

  it("derives deterministic seed UUIDs", () => {
    expect(seedUuid("listing:AD-4821")).toBe(seedUuid("listing:AD-4821"));
    expect(seedUuid("listing:AD-4821")).not.toBe(seedUuid("listing:AD-4816"));
  });
});
