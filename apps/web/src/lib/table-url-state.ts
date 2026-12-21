"use client";

/**
 * Strict `nuqs` URL state for every `/admin/*` table (Phase 9B): curated,
 * readable params (`?q=&status=flagged&minRisk=60&sort=riskScore.asc`)
 * instead of hand-rolled `useSearchParams` patching.
 *
 * Shared keys (every table): `q`, `page` (default 1), `perPage` (default
 * 10), `sort` (`field.asc|desc`), `join` (`and|or` for facet composition).
 * Module keys are declared per table below and validated by enum parsers,
 * so a bad URL simply falls back to `null` (all).
 *
 * `createTableParamsCache` exposes the same parsers server-side via
 * `createSearchParamsCache` for server components that must read the URL
 * (Next 15+ async `searchParams` props).
 */
import {
  createSerializer,
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringEnum,
  useQueryStates,
} from "nuqs";
import { createSearchParamsCache } from "nuqs/server";
import type { AdminTableSorting } from "@/components/admin/admin-data-table";

const SHARED_OPTIONS = {
  shallow: true,
  clearOnDefault: true,
  history: "replace",
  throttleMs: 50,
} as const;

/** `field.asc|field.desc` (or null when unset). */
const sortParser = parseAsString;

/** Keys shared by every admin table. */
export const tableSharedParsers = {
  q: parseAsString,
  page: parseAsInteger.withDefault(1),
  perPage: parseAsInteger.withDefault(10),
  sort: sortParser,
  join: parseAsStringEnum(["and", "or"]),
};

const LISTING_STATUSES = [
  "all",
  "draft",
  "pending",
  "approved",
  "flagged",
  "paused",
  "sold",
  "rejected",
  "expired",
] as const;

const MODERATION_STATUSES = ["all", "pending", "flagged", "approved", "rejected"] as const;
const ASSIGNEES = ["all", "me", "unassigned"] as const;
const SEVERITIES = ["low", "medium", "high"] as const;
const STREAMS = ["moderation", "billing", "trust", "system", "mcp"] as const;
const KYC_STATUSES = ["unverified", "pending", "verified"] as const;
const ROLES = ["user", "moderator", "admin"] as const;
// Tiers are free-form in the ledger schema; the curated set matches the
// boost products surfaced by the billing view.
const TIERS = ["standard", "featured", "spotlight"] as const;

/** `/admin/moderation` — queue quick filters. */
export const moderationTableParsers = {
  ...tableSharedParsers,
  status: parseAsStringEnum([...MODERATION_STATUSES]),
  minRisk: parseAsInteger,
  maxRisk: parseAsInteger,
  assignee: parseAsStringEnum([...ASSIGNEES]),
};

/** `/admin/listings` — inventory filters. */
export const listingsTableParsers = {
  ...tableSharedParsers,
  status: parseAsStringEnum([...LISTING_STATUSES]),
  category: parseAsString,
  location: parseAsString,
};

/** `/admin/users` — people filters. */
export const usersTableParsers = {
  ...tableSharedParsers,
  role: parseAsStringEnum([...ROLES]),
  kyc: parseAsStringEnum([...KYC_STATUSES]),
  banned: parseAsBoolean,
};

/** `/admin/reports` — abuse report filters. */
export const reportsTableParsers = {
  ...tableSharedParsers,
  status: parseAsStringEnum(["open", "resolved", "dismissed"]),
  severity: parseAsStringEnum([...SEVERITIES]),
};

/** `/admin/transactions` — ledger filters. */
export const transactionsTableParsers = {
  ...tableSharedParsers,
  tier: parseAsStringEnum([...TIERS]),
  status: parseAsStringEnum(["pending", "paid", "refunded", "failed"]),
};

/** `/admin/audit-logs` — log stream filter. */
export const auditLogsTableParsers = {
  ...tableSharedParsers,
  stream: parseAsStringEnum([...STREAMS]),
};

/** `/admin/webhooks` — endpoint filters. */
export const webhooksTableParsers = {
  ...tableSharedParsers,
  active: parseAsBoolean,
  event: parseAsString,
};

/**
 * Validates a `field.asc|field.desc` sort param against the table's
 * sortable columns and converts it into the `AdminDataTable` shape.
 */
export function parseSortParam(
  value: string | null,
  allowedColumns: readonly string[],
): AdminTableSorting | null {
  if (!value) return null;
  const match = /^([A-Za-z][A-Za-z0-9_]*)\.(asc|desc)$/.exec(value);
  if (!match) return null;
  if (!allowedColumns.includes(match[1] as string)) return null;
  return { id: match[1] as string, desc: match[2] === "desc" };
}

/** Inverse of `parseSortParam` (`"riskScore.asc"`). */
export function serializeSortParam(sorting: AdminTableSorting | null): string | null {
  if (!sorting) return null;
  return `${sorting.id}.${sorting.desc ? "desc" : "asc"}`;
}

/** Client-side hook wiring for one admin table's URL state. */
export function useAdminTableState<Parsers extends Parameters<typeof useQueryStates>[0]>(
  parsers: Parsers,
) {
  return useQueryStates(parsers, SHARED_OPTIONS);
}

/** Server-side cache for admin page components (Next 15+ async searchParams). */
export function createTableParamsCache<
  Parsers extends Parameters<typeof createSearchParamsCache>[0],
>(parsers: Parsers) {
  return createSearchParamsCache(parsers);
}

/** Builds a shareable saved-view URL from a parsers map + values. */
export function buildTableUrl<Parsers extends Parameters<typeof createSerializer>[0]>(
  basePath: string,
  parsers: Parsers,
  values: Partial<Record<keyof Parsers, unknown>>,
): string {
  const serialize = createSerializer(parsers as never);
  const query = serialize(values as never);
  return query ? `${basePath}?${query.replace(/^\?/, "")}` : basePath;
}
