"use client";

import type {
  AdminAuditLogsParams,
  AdminListingsParams,
  AdminListingsResult,
  AdminReportsParams,
  AdminTransactionsParams,
  AdminUsersParams,
  ModerationBatchItem,
  ModerationDecision,
} from "@opentrove/client";
/**
 * Admin plane query hooks over `@opentrove/client`: the shared overview
 * payload (KPIs, velocity, badges, SLA), the public health probe for the
 * sidebar status tile, and the per-page tables wired to server
 * pagination. Mutations invalidate the overview so every badge and KPI
 * tile refreshes after an admin action.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

/** Shared cache key for the overview payload (badges read it everywhere). */
export const ADMIN_OVERVIEW_KEY = ["admin", "overview"] as const;

export function useAdminOverview() {
  return useQuery({
    queryKey: ADMIN_OVERVIEW_KEY,
    queryFn: () => api.admin.overview(),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

/** Public `/api/v1/health` probe powering the sidebar status tile. */
export interface AdminHealth {
  status: string;
  dbLatencyMs: number | null;
}

export function useAdminHealth() {
  return useQuery({
    queryKey: ["admin", "health"],
    queryFn: async (): Promise<AdminHealth> => {
      const response = await fetch("/api/v1/health", { cache: "no-store" });
      if (!response.ok) return { status: "unreachable", dbLatencyMs: null };
      const envelope = (await response.json()) as { data?: Partial<AdminHealth> };
      return {
        status: envelope.data?.status ?? "unknown",
        dbLatencyMs: envelope.data?.dbLatencyMs ?? null,
      };
    },
    refetchInterval: 60_000,
  });
}

export function useAdminModerationQueue() {
  return useQuery({
    queryKey: ["admin", "moderation"],
    queryFn: () => api.admin.moderationQueue(),
    refetchInterval: 30_000,
  });
}

export function useAdminListings(params: AdminListingsParams) {
  return useQuery({
    queryKey: ["admin", "listings", params],
    queryFn: async (): Promise<AdminListingsResult> => {
      // `format: "csv"` never flows through the JSON table hook; the guard
      // narrows the SDK's `result | string` union for callers.
      const result = await api.admin.listings(params);
      return typeof result === "string" ? { items: [] } : result;
    },
    placeholderData: keepPreviousData,
  });
}

export function useAdminReports(params: AdminReportsParams) {
  return useQuery({
    queryKey: ["admin", "reports", params],
    queryFn: () => api.admin.reports(params),
    placeholderData: keepPreviousData,
  });
}

export function useAdminUsers(params: AdminUsersParams) {
  return useQuery({
    queryKey: ["admin", "users", params],
    queryFn: () => api.admin.users(params),
    placeholderData: keepPreviousData,
  });
}

export function useAdminTransactions(params: AdminTransactionsParams) {
  return useQuery({
    queryKey: ["admin", "transactions", params],
    queryFn: () => api.admin.transactions(params),
    placeholderData: keepPreviousData,
  });
}

export function useAdminAuditLogs(params: AdminAuditLogsParams) {
  return useQuery({
    queryKey: ["admin", "audit-logs", params],
    queryFn: () => api.admin.auditLogs(params),
    placeholderData: keepPreviousData,
  });
}

export function useAdminCategories() {
  return useQuery({
    queryKey: ["admin", "categories"],
    queryFn: () => api.admin.categories(),
  });
}

export function useAdminWebhooks() {
  return useQuery({
    queryKey: ["admin", "webhooks"],
    queryFn: () => api.admin.webhooks(),
  });
}

export function useAdminSettings() {
  return useQuery({
    queryKey: ["admin", "settings"],
    queryFn: () => api.admin.settings(),
  });
}

/** Invalidates every admin cache entry after a mutation. */
export function useInvalidateAdmin() {
  const queryClient = useQueryClient();
  return (keys: readonly unknown[][]) => {
    for (const key of keys) {
      queryClient.invalidateQueries({ queryKey: key });
    }
    queryClient.invalidateQueries({ queryKey: ["admin"] });
  };
}

/** Applies one moderation decision and refreshes admin caches. */
export function useDecideModeration() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ModerationDecision }) =>
      api.admin.decideModeration(id, body),
    onSuccess: () => invalidate([[ADMIN_OVERVIEW_KEY], ["admin", "moderation"]]),
  });
}

/** Applies a batch of moderation decisions in one transaction. */
export function useBulkModeration() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: (decisions: ModerationBatchItem[]) => api.admin.bulkModeration(decisions),
    onSuccess: () => invalidate([[ADMIN_OVERVIEW_KEY], ["admin", "moderation"]]),
  });
}

/** Duplicate-cluster + price-context insights for the Risk Inspector (9C-4). */
export function useListingSimilarity(publicId: string | null) {
  return useQuery({
    queryKey: ["admin", "listing-similarity", publicId],
    queryFn: () => api.admin.listingSimilarity(publicId as string),
    enabled: Boolean(publicId),
    staleTime: 30_000,
  });
}

/** Assign/unassign a listing to an admin/moderator (9C-5). */
export function useModerationAssign() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: ({ id, assigneeId }: { id: string; assigneeId: string | null }) =>
      api.admin.assignModeration(id, assigneeId),
    onSuccess: () => invalidate([[ADMIN_OVERVIEW_KEY], ["admin", "moderation"]]),
  });
}

/** Moderation-stream audit rows for the inspector's assignment timeline. */
export function useAssignmentTimeline(publicId: string | null) {
  return useQuery({
    queryKey: ["admin", "assignment-timeline", publicId],
    queryFn: () =>
      api.admin.auditLogs({ stream: "moderation", q: publicId as string, pageSize: 20 }),
    enabled: Boolean(publicId),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    select: (data) =>
      data.items.filter((row) =>
        ["moderation.assigned", "moderation.unassigned"].includes(row.action),
      ),
  });
}
