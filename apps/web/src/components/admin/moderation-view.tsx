"use client";

import type { AdminListingSummary, ListingStatus } from "@opentrove/client";
import { Ban, CheckCircle2, Eye, Flag, SearchX, ShieldAlert, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
/**
 * `/admin/moderation` — the Moderation Queue. Server-paginated
 * `AdminDataTable` over every status (quick filter tabs: All / Pending /
 * Flagged / Approved / Rejected, URL-synced `q` search, lowest risk score
 * first), multi-row bulk approve / reject / flag / delete through the
 * ACID batch endpoint, and the sticky side-by-side Risk Inspector.
 */
import type { AdminTableColumnDef } from "@/components/admin/admin-data-table";
import { AdminDataTable } from "@/components/admin/admin-data-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { REJECT_PRESETS, RiskInspector, riskBadgeClass } from "@/components/admin/risk-inspector";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAdminListings, useBulkModeration } from "@/hooks/api/admin";
import { useCurrencyRates } from "@/hooks/api/catalog";
import { usePreferences } from "@/hooks/use-preferences";
import { formatPrice, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS_TABS: Array<{ label: string; value?: ListingStatus }> = [
  { label: "All" },
  { label: "Pending", value: "pending" },
  { label: "Flagged", value: "flagged" },
  { label: "Approved", value: "approved" },
  { label: "Rejected", value: "rejected" },
];

const STATUS_BADGE: Record<string, string> = {
  approved: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  pending: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  flagged: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  rejected: "border-purple-500/40 bg-purple-500/10 text-purple-600 dark:text-purple-400",
  paused: "border-border bg-muted text-muted-foreground",
  sold: "border-indigo-500/40 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  draft: "border-border bg-muted text-muted-foreground",
};

export function ModerationView() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { currency } = usePreferences();
  const { data: ratesData } = useCurrencyRates();
  const rates = ratesData?.rates;

  const q = searchParams.get("q") ?? "";
  const statusParam = (searchParams.get("status") ?? undefined) as ListingStatus | undefined;
  const page = Number(searchParams.get("page") ?? "1") || 1;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkRejectOpen, setBulkRejectOpen] = useState(false);
  const [bulkRejectReason, setBulkRejectReason] = useState<string>(REJECT_PRESETS[0] ?? "");

  const updateParams = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || value === "") {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    router.replace(`/admin/moderation${next.size > 0 ? `?${next}` : ""}`);
  };

  const { data, isPending } = useAdminListings({
    q: q || undefined,
    status: statusParam,
    sortBy: "riskScore",
    sortDir: "asc",
    page,
    pageSize: 10,
  });

  const bulk = useBulkModeration();

  const runBulk = (action: "approve" | "reject" | "flag" | "delete", note?: string) => {
    const ids = selectedIds;
    if (ids.length === 0) return;
    bulk.mutate(
      ids.map((listingId) => ({
        listingId,
        action,
        ...(note !== undefined ? { note } : {}),
      })),
      {
        onSuccess: (result) => {
          const failed = result.results.filter((row) => !row.ok).length;
          if (failed > 0) {
            toast.warning(`${result.applied} applied, ${failed} failed`);
          } else {
            toast.success(`${result.applied} listing${result.applied === 1 ? "" : "s"} ${action}d`);
          }
        },
        onError: (error: unknown) =>
          toast.error(error instanceof Error ? error.message : "Batch failed"),
      },
    );
  };

  const columns: AdminTableColumnDef<AdminListingSummary>[] = [
    {
      accessorKey: "publicId",
      header: "Listing",
      enableHiding: false,
      cell: ({ row }) => (
        <div className="min-w-36">
          <Link
            href={`/listings/${row.original.publicId}`}
            target="_blank"
            className="font-mono text-xs font-semibold hover:underline"
          >
            {row.original.publicId}
          </Link>
          <p className="mt-0.5 max-w-48 truncate text-sm">{row.original.title}</p>
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-xs font-semibold capitalize",
            STATUS_BADGE[row.original.status] ?? "border-border bg-muted text-muted-foreground",
          )}
        >
          {row.original.status}
        </span>
      ),
    },
    {
      accessorKey: "riskScore",
      header: "Risk",
      cell: ({ row }) => (
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-xs font-bold tabular-nums",
            riskBadgeClass(row.original.riskScore),
          )}
        >
          {row.original.riskScore}
        </span>
      ),
    },
    {
      accessorKey: "sellerHandle",
      header: "Seller",
      cell: ({ row }) => (
        <div className="min-w-28">
          <p className="text-sm">@{row.original.sellerHandle ?? "removed"}</p>
          {row.original.sellerKyc === "verified" ? (
            <Badge
              variant="outline"
              className="mt-0.5 border-emerald-500/40 bg-emerald-500/10 px-1.5 text-[10px] text-emerald-600 dark:text-emerald-400"
            >
              KYC
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      accessorKey: "priceCents",
      header: "Price",
      cell: ({ row }) => (
        <span className="text-sm tabular-nums">
          {formatPrice(row.original.priceCents, currency, rates)}
        </span>
      ),
    },
    {
      accessorKey: "createdAt",
      header: "Listed",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">{timeAgo(row.original.createdAt)}</span>
      ),
    },
    {
      id: "inspect",
      header: "",
      enableHiding: false,
      cell: ({ row }) => (
        <Button
          size="sm"
          variant={selectedId === row.original.publicId ? "default" : "outline"}
          className="h-7"
          onClick={() =>
            setSelectedId(selectedId === row.original.publicId ? null : row.original.publicId)
          }
        >
          <Eye aria-hidden="true" className="size-3.5" />
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Moderation Queue"
        description="Risk-gated queue sorted by trust score — inspect side-by-side, then approve, reject with reason, spotlight, or delete in bulk."
      />

      <div className="mb-3 flex flex-wrap gap-1.5">
        {STATUS_TABS.map((tab) => {
          const active = statusParam === tab.value;
          return (
            <Button
              key={tab.label}
              size="sm"
              variant={active ? "default" : "outline"}
              className="h-8"
              aria-pressed={active}
              onClick={() => updateParams({ status: tab.value, page: undefined })}
            >
              {tab.label}
            </Button>
          );
        })}
      </div>

      <div className={cn("grid gap-4", selectedId ? "xl:grid-cols-[minmax(0,1fr)_380px]" : "")}>
        <AdminDataTable
          ariaLabel="Moderation queue"
          columns={columns}
          data={data?.items ?? []}
          isLoading={isPending}
          getRowId={(row) => row.publicId}
          onSelectionChange={setSelectedIds}
          bulkActions={() => (
            <>
              <Button
                size="sm"
                className="h-8"
                disabled={bulk.isPending}
                onClick={() => runBulk("approve")}
              >
                <CheckCircle2 aria-hidden="true" className="size-4" />
                Approve
              </Button>
              <Button
                size="sm"
                variant="destructive"
                className="h-8"
                onClick={() => setBulkRejectOpen(true)}
              >
                <ShieldAlert aria-hidden="true" className="size-4" />
                Reject…
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8"
                disabled={bulk.isPending}
                onClick={() => runBulk("flag")}
              >
                <Flag aria-hidden="true" className="size-4" />
                Flag
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 text-destructive hover:text-destructive"
                disabled={bulk.isPending}
                onClick={() => runBulk("delete")}
              >
                <Trash2 aria-hidden="true" className="size-4" />
                Delete
              </Button>
            </>
          )}
          search={{
            value: q,
            onChange: (value) => updateParams({ q: value, page: undefined }),
            placeholder: "Search title or AD-ID…",
          }}
          onReset={() => updateParams({ q: undefined, status: undefined, page: undefined })}
          serverPagination={{
            page,
            pageSize: 10,
            total: data?.total ?? 0,
            onPageChange: (next) => updateParams({ page: String(next) }),
          }}
          serverSorting={{ id: "riskScore", desc: false }}
          onServerSortingChange={(sorting) => {
            toast.info("Queue stays risk-ordered (ascending) for moderation safety");
            void sorting;
          }}
          emptyTitle="Queue is clear"
          emptyDescription="No listings match the current filters."
        />

        {selectedId ? (
          <RiskInspector
            publicId={selectedId}
            riskScore={data?.items.find((row) => row.publicId === selectedId)?.riskScore ?? 0}
            riskReasons={data?.items.find((row) => row.publicId === selectedId)?.riskReasons ?? []}
            onClose={() => setSelectedId(null)}
          />
        ) : null}
      </div>

      {/* Bulk reject dialog */}
      <Dialog open={bulkRejectOpen} onOpenChange={setBulkRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject selected listings</DialogTitle>
            <DialogDescription>
              The reason is stored as the rejection note each seller sees on their profile.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            {REJECT_PRESETS.map((preset) => (
              <Button
                key={preset}
                size="sm"
                variant={bulkRejectReason === preset ? "default" : "outline"}
                className="h-7 text-xs"
                onClick={() => setBulkRejectReason(preset)}
              >
                {preset}
              </Button>
            ))}
          </div>
          <Input
            value={bulkRejectReason}
            onChange={(event) => setBulkRejectReason(event.target.value)}
            placeholder="Or type a custom reason…"
            maxLength={500}
            aria-label="Rejection reason"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setBulkRejectOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={bulkRejectReason.trim().length === 0 || bulk.isPending}
              onClick={() => {
                setBulkRejectOpen(false);
                runBulk("reject", bulkRejectReason.trim());
              }}
            >
              <Ban aria-hidden="true" className="size-4" />
              Reject selected
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {q && data?.items.length === 0 && !isPending ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <SearchX aria-hidden="true" className="size-4" />
          No listing matches “{q}”. Try the full AD-ID or a title fragment.
        </p>
      ) : null}
    </div>
  );
}
