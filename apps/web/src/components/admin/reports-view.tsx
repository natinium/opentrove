"use client";

import type { AdminReportRecord, ReportSeverity, ReportStatus } from "@opentrove/client";
import { useMutation } from "@tanstack/react-query";
import { Ban, ShieldCheck, XCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
/**
 * `/admin/reports` — Abuse & Safety Reports: the community report inbox
 * with severity badges, the reported listing (linked AD-ID), reporter
 * handle, and 1-click **Take Down Ad** (optionally suspending the seller)
 * or **Dismiss** — both stamping `resolvedBy`/`resolvedAt` and auditing.
 */
import type { AdminTableColumnDef } from "@/components/admin/admin-data-table";
import { AdminDataTable } from "@/components/admin/admin-data-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAdminReports, useInvalidateAdmin } from "@/hooks/api/admin";
import { api } from "@/lib/api-client";
import { timeAgo } from "@/lib/format";
import { reportsTableParsers, useAdminTableState } from "@/lib/table-url-state";
import { cn } from "@/lib/utils";

const SEVERITY_BADGE: Record<string, string> = {
  critical: "border-rose-500/50 bg-rose-500/15 text-rose-600 dark:text-rose-400",
  high: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  medium: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  low: "border-border bg-muted text-muted-foreground",
};

export function ReportsView() {
  const [tableState, patch] = useAdminTableState(reportsTableParsers);
  const { status, severity, page } = tableState;
  const [takedown, setTakedown] = useState<AdminReportRecord | null>(null);
  const [suspendSeller, setSuspendSeller] = useState(false);
  const [resolutionNote, setResolutionNote] = useState("");

  const { data, isPending } = useAdminReports({
    status: status ?? undefined,
    severity: severity ?? undefined,
    page,
    pageSize: 10,
  });

  const invalidate = useInvalidateAdmin();

  const resolveMutation = useMutation({
    mutationFn: async ({
      report,
      result,
      note,
      banSeller,
    }: {
      report: AdminReportRecord;
      result: "resolved" | "dismissed";
      note?: string;
      banSeller?: boolean;
    }) => {
      if (result === "resolved") {
        // Takedown: remove the reported listing first, then optionally
        // suspend the seller, then close the report.
        await api.admin.decideModeration(report.listingPublicId ?? report.listingId, {
          action: "delete",
          note: note ?? "Removed in response to a community report",
        });
        if (banSeller) {
          const detail = await api.listings.get(report.listingPublicId ?? report.listingId);
          await api.admin.banUser(detail.seller.id, {
            banReason: note?.trim() || "Reported listing removed for policy violation",
          });
        }
      }
      return api.admin.resolveReport(report.publicId, {
        status: result,
        resolutionNote: note,
      });
    },
    onSuccess: (_, variables) => {
      toast.success(
        variables.result === "resolved"
          ? `${variables.report.publicId} resolved — listing taken down`
          : `${variables.report.publicId} dismissed`,
      );
      invalidate([
        ["admin", "reports"],
        ["admin", "overview"],
      ]);
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Action failed"),
  });

  const columns: AdminTableColumnDef<AdminReportRecord>[] = [
    {
      accessorKey: "publicId",
      header: "Report",
      enableHiding: false,
      cell: ({ row }) => (
        <div className="min-w-32">
          <span className="font-mono text-xs font-semibold">{row.original.publicId}</span>
          <p className="mt-0.5 text-sm">{row.original.reason}</p>
        </div>
      ),
    },
    {
      accessorKey: "severity",
      header: "Severity",
      cell: ({ row }) => (
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-xs font-bold capitalize",
            SEVERITY_BADGE[row.original.severity] ?? "border-border bg-muted text-muted-foreground",
          )}
        >
          {row.original.severity}
        </span>
      ),
    },
    {
      accessorKey: "listingPublicId",
      header: "Target",
      cell: ({ row }) =>
        row.original.listingPublicId ? (
          <Link
            href={`/listings/${row.original.listingPublicId}`}
            target="_blank"
            className="max-w-44 truncate text-sm font-medium hover:underline"
          >
            <span className="font-mono text-xs">{row.original.listingPublicId}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {row.original.listingTitle}
            </span>
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">Removed</span>
        ),
    },
    {
      accessorKey: "reporterHandle",
      header: "Reporter",
      cell: ({ row }) => (
        <span className="text-sm">@{row.original.reporterHandle ?? "unknown"}</span>
      ),
    },
    {
      accessorKey: "details",
      header: "Details",
      cell: ({ row }) => (
        <p
          className="max-w-56 truncate text-xs text-muted-foreground"
          title={row.original.details ?? ""}
        >
          {row.original.details ?? "—"}
        </p>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant="outline" className="capitalize">
          {row.original.status}
        </Badge>
      ),
    },
    {
      accessorKey: "createdAt",
      header: "Filed",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">{timeAgo(row.original.createdAt)}</span>
      ),
    },
    {
      id: "actions",
      header: "",
      enableHiding: false,
      cell: ({ row }) =>
        row.original.status === "open" ? (
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="destructive"
              className="h-7 text-xs"
              onClick={() => {
                setTakedown(row.original);
                setSuspendSeller(false);
                setResolutionNote("");
              }}
            >
              <Ban aria-hidden="true" className="size-3.5" />
              Take Down…
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              disabled={resolveMutation.isPending}
              onClick={() => resolveMutation.mutate({ report: row.original, result: "dismissed" })}
            >
              <XCircle aria-hidden="true" className="size-3.5" />
              Dismiss
            </Button>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Closed</span>
        ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Abuse Reports"
        description="Community safety inbox — take reported ads down (optionally suspending the seller) or dismiss with an audit trail."
      />

      <AdminDataTable
        ariaLabel="Abuse reports"
        columns={columns}
        data={data?.items ?? []}
        isLoading={isPending}
        facets={[
          {
            id: "status",
            label: "Status",
            value: status ?? undefined,
            options: [
              { label: "Open", value: "open" },
              { label: "Resolved", value: "resolved" },
              { label: "Dismissed", value: "dismissed" },
            ],
            onChange: (value) => {
              void patch({ status: (value as ReportStatus | null) ?? null, page: null });
            },
          },
          {
            id: "severity",
            label: "Severity",
            value: severity ?? undefined,
            options: [
              { label: "Critical", value: "critical" },
              { label: "High", value: "high" },
              { label: "Medium", value: "medium" },
              { label: "Low", value: "low" },
            ],
            onChange: (value) => {
              void patch({ severity: (value as ReportSeverity | null) ?? null, page: null });
            },
          },
        ]}
        onReset={() => {
          void patch({ status: null, severity: null, page: null });
        }}
        serverPagination={{
          page,
          pageSize: 10,
          total: data?.total ?? 0,
          onPageChange: (next) => void patch({ page: next }),
        }}
        emptyTitle="No reports"
        emptyDescription="Nothing in the safety inbox for these filters."
      />

      {/* Take-down dialog */}
      <Dialog open={takedown !== null} onOpenChange={(open) => !open && setTakedown(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="size-4 text-destructive" />
              Take down {takedown?.publicId}
            </DialogTitle>
            <DialogDescription>
              Deletes the reported listing and closes the report as resolved.
              {takedown?.listingPublicId ? (
                <>
                  {" "}
                  Target:{" "}
                  <Link
                    href={`/listings/${takedown.listingPublicId}`}
                    target="_blank"
                    className="font-mono underline underline-offset-2"
                  >
                    {takedown.listingPublicId}
                  </Link>
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <span className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm">
            <Checkbox
              checked={suspendSeller}
              onCheckedChange={(checked) => setSuspendSeller(checked === true)}
              aria-label="Also suspend the seller"
            />
            Also suspend the seller (bans the account behind this ad)
          </span>
          <Textarea
            value={resolutionNote}
            onChange={(event) => setResolutionNote(event.target.value)}
            placeholder="Resolution note (audit trail, e.g. 'Confirmed off-platform payment scam')"
            aria-label="Resolution note"
            rows={3}
            maxLength={500}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setTakedown(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={resolveMutation.isPending}
              onClick={() => {
                if (!takedown) return;
                resolveMutation.mutate({
                  report: takedown,
                  result: "resolved",
                  note: resolutionNote.trim() || undefined,
                  banSeller: suspendSeller,
                });
                setTakedown(null);
              }}
            >
              <Ban aria-hidden="true" className="size-4" />
              Take Down Ad
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
