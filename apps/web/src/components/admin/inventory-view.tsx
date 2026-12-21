"use client";

import type { AdminListingSummary, ListingStatus } from "@opentrove/client";
import { Download, Sparkles, Star, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
/**
 * `/admin/listings` — All Inventory: the full server-paginated staff
 * table across every status (search, category/location/status facets,
 * sorting), inline spotlight toggles, bulk spotlight/delete, and the
 * inventory CSV export.
 */
import type { AdminTableColumnDef } from "@/components/admin/admin-data-table";
import { AdminDataTable } from "@/components/admin/admin-data-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { riskBadgeClass } from "@/components/admin/risk-inspector";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  useAdminCategories,
  useAdminListings,
  useAdminOverview,
  useBulkModeration,
  useDecideModeration,
  useInvalidateAdmin,
} from "@/hooks/api/admin";
import { useCurrencyRates } from "@/hooks/api/catalog";
import { usePreferences } from "@/hooks/use-preferences";
import { api } from "@/lib/api-client";
import { formatPrice, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS_OPTIONS: Array<{ label: string; value: ListingStatus }> = [
  { label: "Approved", value: "approved" },
  { label: "Pending", value: "pending" },
  { label: "Flagged", value: "flagged" },
  { label: "Rejected", value: "rejected" },
  { label: "Paused", value: "paused" },
  { label: "Sold", value: "sold" },
];

const SORT_OPTIONS = [
  { label: "Newest", value: "createdAt:desc" },
  { label: "Oldest", value: "createdAt:asc" },
  { label: "Risk high", value: "riskScore:desc" },
  { label: "Risk low", value: "riskScore:asc" },
  { label: "Price high", value: "priceCents:desc" },
  { label: "Price low", value: "priceCents:asc" },
  { label: "Most viewed", value: "viewsCount:desc" },
] as const;

export function InventoryView() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { currency } = usePreferences();
  const { data: ratesData } = useCurrencyRates();
  const rates = ratesData?.rates;

  const q = searchParams.get("q") ?? "";
  const status = (searchParams.get("status") ?? undefined) as ListingStatus | undefined;
  const category = searchParams.get("category") ?? undefined;
  const location = searchParams.get("location") ?? undefined;
  const [sortParam, setSortParam] = useState("createdAt:desc");
  const page = Number(searchParams.get("page") ?? "1") || 1;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data: categoriesData } = useAdminCategories();
  const { data: overview } = useAdminOverview();
  const decide = useDecideModeration();
  const bulk = useBulkModeration();
  const invalidate = useInvalidateAdmin();

  const [sortBy, sortDir] = sortParam.split(":") as [
    "createdAt" | "riskScore" | "priceCents" | "viewsCount",
    "asc" | "desc",
  ];

  const updateParams = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (!value) {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    router.replace(`/admin/listings${next.size > 0 ? `?${next}` : ""}`);
  };

  const { data, isPending } = useAdminListings({
    q: q || undefined,
    status,
    category,
    location,
    sortBy,
    sortDir,
    page,
    pageSize: 10,
  });

  const toggleSpotlight = (row: AdminListingSummary, featured: boolean) => {
    decide.mutate(
      {
        id: row.publicId,
        body: featured ? { action: "unfeature" } : { action: "feature", tier: "featured" },
      },
      {
        onSuccess: (result) =>
          toast.success(
            `${row.publicId}: ${result.action === "feature" ? "spotlight granted" : "placement removed"}`,
          ),
        onError: (error: unknown) =>
          toast.error(error instanceof Error ? error.message : "Toggle failed"),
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
          <span className="font-mono text-xs font-semibold">{row.original.publicId}</span>
          <p className="mt-0.5 max-w-48 truncate text-sm">{row.original.title}</p>
          <p className="text-[11px] text-muted-foreground">
            {row.original.category}
            {row.original.location ? ` · ${row.original.location}` : ""}
          </p>
        </div>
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
      accessorKey: "featured",
      header: "Placement",
      cell: ({ row }) => (
        <Button
          size="sm"
          variant={row.original.featured ? "default" : "outline"}
          className="h-7 text-xs"
          aria-pressed={row.original.featured}
          disabled={decide.isPending}
          onClick={() => toggleSpotlight(row.original, Boolean(row.original.featured))}
        >
          {row.original.featured ? (
            <>
              <Star aria-hidden="true" className="size-3.5" />
              {row.original.featuredTier === "spotlight" ? "Spotlight" : "Featured"}
            </>
          ) : (
            <>
              <Sparkles aria-hidden="true" className="size-3.5" />
              Organic
            </>
          )}
        </Button>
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
      accessorKey: "priceCents",
      header: "Price",
      cell: ({ row }) => (
        <span className="text-sm tabular-nums">
          {formatPrice(row.original.priceCents, currency, rates)}
        </span>
      ),
    },
    {
      accessorKey: "views",
      header: "Views",
      cell: ({ row }) => <span className="text-sm tabular-nums">{row.original.views}</span>,
    },
    {
      accessorKey: "createdAt",
      header: "Listed",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">{timeAgo(row.original.createdAt)}</span>
      ),
    },
  ];

  const runBulk = (action: "feature" | "delete") => {
    bulk.mutate(
      selectedIds.map((listingId) =>
        action === "feature"
          ? { listingId, action: "feature" as const, tier: "featured" as const }
          : { listingId, action: "delete" as const },
      ),
      {
        onSuccess: (result) => {
          const failed = result.results.filter((row) => !row.ok).length;
          if (failed > 0) {
            toast.warning(`${result.applied} applied, ${failed} failed`);
          } else {
            toast.success(`${result.applied} listing${result.applied === 1 ? "" : "s"} updated`);
          }
        },
        onError: (error: unknown) =>
          toast.error(error instanceof Error ? error.message : "Batch failed"),
      },
    );
  };

  const exportCsv = () => {
    void api.admin
      .listings({ format: "csv" })
      .then((csv) => {
        if (typeof csv !== "string") return;
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const href = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.download = "opentrove-listings.csv";
        anchor.click();
        URL.revokeObjectURL(href);
        toast.success("Inventory CSV exported");
      })
      .catch(() => invalidate([]));
  };

  return (
    <div>
      <AdminPageHeader
        title="All Inventory"
        description="Every listing across all statuses — search, filter by category, location, and status, toggle placements inline, and export the filtered table as CSV."
        actions={
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download aria-hidden="true" className="size-4" />
            Export CSV
          </Button>
        }
      />

      <AdminDataTable
        ariaLabel="All inventory"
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
              onClick={() => runBulk("feature")}
            >
              <Sparkles aria-hidden="true" className="size-4" />
              Spotlight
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
        facets={[
          {
            id: "status",
            label: "Status",
            value: status,
            options: STATUS_OPTIONS.map((option) => ({ label: option.label, value: option.value })),
            onChange: (value) => updateParams({ status: value, page: undefined }),
          },
          {
            id: "category",
            label: "Category",
            value: category,
            options: (categoriesData?.items ?? []).map((item) => ({
              label: item.name,
              value: item.slug,
            })),
            onChange: (value) => updateParams({ category: value, page: undefined }),
          },
          {
            id: "location",
            label: "Location",
            value: location,
            options: (overview?.cityLiquidity ?? []).map((city) => ({
              label: city.name,
              value: city.slug,
            })),
            onChange: (value) => updateParams({ location: value, page: undefined }),
          },
        ]}
        toolbarExtra={
          <select
            aria-label="Sort inventory"
            value={sortParam}
            onChange={(event) => setSortParam(event.target.value)}
            className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        }
        onReset={() =>
          updateParams({
            q: undefined,
            status: undefined,
            category: undefined,
            location: undefined,
            page: undefined,
          })
        }
        serverPagination={{
          page,
          pageSize: 10,
          total: data?.total ?? 0,
          onPageChange: (next) => updateParams({ page: String(next) }),
        }}
        emptyTitle="No listings match"
        emptyDescription="Adjust the filters or search for a different AD-ID."
      />
    </div>
  );
}
