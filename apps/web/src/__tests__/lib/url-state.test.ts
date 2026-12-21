/**
 * Strict nuqs URL state suites: parser round-trips (defaults,
 * clearOnDefault, enum clamping) for the storefront `/explore` filters and
 * the admin table param layer (`sort` validation, per-module parsers).
 */
import { describe, expect, it } from "vitest";
import {
  EXPLORE_CONDITION_VALUES,
  exploreFilterParsers,
  PROFILE_TAB_VALUES,
  profileParsers,
} from "@/lib/explore-url-state";
import {
  auditLogsTableParsers,
  listingsTableParsers,
  moderationTableParsers,
  parseSortParam,
  reportsTableParsers,
  serializeSortParam,
  tableSharedParsers,
  transactionsTableParsers,
  usersTableParsers,
  webhooksTableParsers,
} from "@/lib/table-url-state";

describe("explore-url-state parsers", () => {
  it("round-trips the static filter keys through URL units", () => {
    const q = exploreFilterParsers.q.parse("macbook pro");
    expect(q).toBe("macbook pro");
    expect(exploreFilterParsers.q.parseServerSide(undefined)).toBeNull();

    expect(exploreFilterParsers.minPrice.parse("199.5")).toBeCloseTo(199.5);
    expect(exploreFilterParsers.minPrice.parse("abc")).toBeNull();

    expect(exploreFilterParsers.verifiedOnly.parse("true")).toBe(true);
    expect(exploreFilterParsers.verifiedOnly.parse("false")).toBe(false);
    expect(exploreFilterParsers.verifiedOnly.parseServerSide(undefined)).toBeNull();
  });

  it("clamps condition and sort to their enums", () => {
    expect(exploreFilterParsers.condition.parse("brand_new")).toBe("brand_new");
    expect(exploreFilterParsers.condition.parse("bogus")).toBeNull();
    expect(EXPLORE_CONDITION_VALUES).not.toContain("new");

    expect(exploreFilterParsers.sort.parse("price_asc")).toBe("price_asc");
    expect(exploreFilterParsers.sort.parse("first")).toBeNull();
  });

  it("defaults the profile tab and clears it on default", () => {
    expect(profileParsers.tab.parse("saved")).toBe("saved");
    expect(profileParsers.tab.parseServerSide(undefined)).toBe("listings");
    expect(profileParsers.tab.defaultValue).toBe("listings");
    expect(PROFILE_TAB_VALUES).toEqual(["listings", "saved", "messages"]);
  });
});

describe("table-url-state parsers", () => {
  it("shares q/page/perPage/sort/join keys with sane defaults", () => {
    expect(tableSharedParsers.page.parseServerSide(undefined)).toBe(1);
    expect(tableSharedParsers.page.parse("3")).toBe(3);
    expect(tableSharedParsers.page.parseServerSide("nope")).toBe(1);
    expect(tableSharedParsers.perPage.defaultValue).toBe(10);
    expect(tableSharedParsers.q.parseServerSide(undefined)).toBeNull();
    expect(tableSharedParsers.join.parse("or")).toBe("or");
    expect(tableSharedParsers.join.parse("xor")).toBeNull();
  });

  it("validates the sort param against the table's sortable columns", () => {
    expect(parseSortParam("riskScore.asc", ["riskScore", "createdAt"])).toEqual({
      id: "riskScore",
      desc: false,
    });
    expect(parseSortParam("priceCents.desc", ["priceCents"])).toEqual({
      id: "priceCents",
      desc: true,
    });
    expect(parseSortParam("priceCents.desc", ["riskScore"])).toBeNull();
    expect(parseSortParam("riskScore:asc", ["riskScore"])).toBeNull();
    expect(parseSortParam("__proto__.desc", ["__proto__"])).toBeNull();
    expect(parseSortParam(null, ["riskScore"])).toBeNull();
    expect(serializeSortParam({ id: "riskScore", desc: true })).toBe("riskScore.desc");
    expect(serializeSortParam(null)).toBeNull();
  });

  it("clamps every module's enum params to their curated sets", () => {
    expect(moderationTableParsers.status.parse("flagged")).toBe("flagged");
    expect(moderationTableParsers.status.parse("bogus")).toBeNull();
    expect(moderationTableParsers.assignee.parse("me")).toBe("me");
    expect(moderationTableParsers.minRisk.parse("60")).toBe(60);
    expect(moderationTableParsers.maxRisk.parse("40")).toBe(40);

    expect(listingsTableParsers.status.parse("sold")).toBe("sold");
    expect(listingsTableParsers.location.parse("addis")).toBe("addis");

    expect(usersTableParsers.role.parse("admin")).toBe("admin");
    expect(usersTableParsers.kyc.parse("verified")).toBe("verified");
    expect(usersTableParsers.banned.parse("true")).toBe(true);
    expect(usersTableParsers.banned.parseServerSide(undefined)).toBeNull();

    expect(reportsTableParsers.severity.parse("critical")).toBeNull();
    expect(reportsTableParsers.severity.parse("high")).toBe("high");
    expect(reportsTableParsers.status.parse("resolved")).toBe("resolved");

    expect(transactionsTableParsers.tier.parse("spotlight")).toBe("spotlight");

    expect(auditLogsTableParsers.stream.parse("moderation")).toBe("moderation");

    expect(webhooksTableParsers.active.parse("false")).toBe(false);
    expect(webhooksTableParsers.event.parse("listing.approved")).toBe("listing.approved");
  });
});
