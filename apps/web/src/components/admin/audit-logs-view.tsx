"use client";

import type { AuditLogRecord } from "@opentrove/client";
import { useState } from "react";
/**
 * `/admin/audit-logs` — the append-only System Audit Trail: filter by
 * stream (moderation, billing, trust, system, mcp) and search by actor,
 * target, or summary across every audited action.
 */
import type { AdminTableColumnDef } from "@/components/admin/admin-data-table";
import { AdminDataTable } from "@/components/admin/admin-data-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { useAdminAuditLogs } from "@/hooks/api/admin";
import { timeAgo } from "@/lib/format";
import { auditLogsTableParsers, useAdminTableState } from "@/lib/table-url-state";

const STREAM_BADGE: Record<string, string> = {
  moderation: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  billing: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  trust: "border-indigo-500/40 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  system: "border-purple-500/40 bg-purple-500/10 text-purple-600 dark:text-purple-400",
  mcp: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
};

export function AuditLogsView() {
  const [tableState, patch] = useAdminTableState(auditLogsTableParsers);
  const { stream, q, page } = tableState;

  const { data, isPending } = useAdminAuditLogs({
    stream: stream ?? undefined,
    q: q || undefined,
    page,
    pageSize: 10,
  });

  const columns: AdminTableColumnDef<AuditLogRecord>[] = [
    {
      accessorKey: "publicId",
      header: "Event",
      enableHiding: false,
      cell: ({ row }) => (
        <div className="min-w-44">
          <span className="font-mono text-xs font-semibold">{row.original.publicId}</span>
          <p className="mt-0.5 max-w-72 text-sm">{row.original.summary}</p>
        </div>
      ),
    },
    {
      accessorKey: "stream",
      header: "Stream",
      cell: ({ row }) => (
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase ${STREAM_BADGE[row.original.stream] ?? ""}`}
        >
          {row.original.stream}
        </span>
      ),
    },
    {
      accessorKey: "action",
      header: "Action",
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.action}</span>,
    },
    {
      accessorKey: "actorLabel",
      header: "Actor",
      cell: ({ row }) => <span className="text-sm">@{row.original.actorLabel}</span>,
    },
    {
      accessorKey: "targetId",
      header: "Target",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.targetType}:{row.original.targetId}
        </span>
      ),
    },
    {
      accessorKey: "createdAt",
      header: "When",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">{timeAgo(row.original.createdAt)}</span>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Audit Logs"
        description="Every governance action on the platform — moderation decisions, bans, billing, trust, system, and MCP streams — append-only and searchable."
      />

      <AdminDataTable
        ariaLabel="Audit trail"
        columns={columns}
        data={data?.items ?? []}
        isLoading={isPending}
        search={{
          value: q ?? undefined,
          onChange: (value) => {
            void patch({ q: value || null, page: null });
          },
          placeholder: "Search actor, target, or summary…",
        }}
        facets={[
          {
            id: "stream",
            label: "Stream",
            value: stream ?? undefined,
            options: [
              { label: "Moderation", value: "moderation" },
              { label: "Billing", value: "billing" },
              { label: "Trust", value: "trust" },
              { label: "System", value: "system" },
              { label: "MCP", value: "mcp" },
            ],
            onChange: (value) => {
              void patch({
                stream: (value as AuditLogRecord["stream"] | null) ?? null,
                page: null,
              });
            },
          },
        ]}
        onReset={() => {
          void patch({ stream: null, q: null, page: null });
        }}
        serverPagination={{
          page,
          pageSize: 10,
          total: data?.total ?? 0,
          onPageChange: (next) => void patch({ page: next }),
        }}
        emptyTitle="No audit events"
        emptyDescription="Governance actions land here as they happen."
      />
    </div>
  );
}
