"use client";

import type {
  AdminListingSummary,
  AdminListingsResult,
  ListingDetail,
  ListingStatus,
} from "@opentrove/client";
import { useQuery } from "@tanstack/react-query";
import { Download, Eye, Flag, ListChecks, Sparkles, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
/**
 * `/admin/listings` — All Inventory (v2, Phase 9B): strict nuqs URL state
 * (`?q=&status=&category=&location=&page=&perPage=&sort=`), DiceUI faceted
 * pickers with live SQL counts, keyboard row navigation, and the row
 * **Inventory Sheet** (`DataTableSheet`) — gallery, dynamic attributes,
 * price, seller card + KYC badge, risk score + reasons, and 1-click
 * Spotlight / Approve / Flag / Delete actions.
 */
import { AdminDataTable, type AdminTableColumnDef } from "@/components/admin/admin-data-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { DataTableSheet } from "@/components/admin/data-table-sheet";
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
import {
  listingsTableParsers,
  parseSortParam,
  serializeSortParam,
  useAdminTableState,
} from "@/lib/table-url-state";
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
  { label: "Newest", value: "createdAt.desc" },
  { label: "Oldest", value: "createdAt.asc" },
  { label: "Risk high", value: "riskScore.desc" },
  { label: "Risk low", value: "riskScore.asc" },
  { label: "Price high", value: "priceCents.desc" },
  { label: "Price low", value: "priceCents.asc" },
  { label: "Most viewed", value: "viewsCount.desc" },
] as const;

const SORTABLE_COLUMNS = ["createdAt", "riskScore", "priceCents", "viewsCount"] as const;

/** Refocus the underlying table row after the sheet closes. */
function refocusRow(rowId: string | null) {
  if (!rowId) return;
  const row = document.querySelector<HTMLElement>(`tr[data-row-id="${rowId}"]`);
  row?.focus();
}

export function InventoryView() {
  const [tableState, patch] = useAdminTableState(listingsTableParsers);
  const { q, status, category, location, page, perPage, sort } = tableState;
  const { currency } = usePreferences();
  const { data: ratesData } = useCurrencyRates();
  const rates = ratesData?.rates;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeListingId, setActiveListingId] = useState<string | null>(null);

  const { data: categoriesData } = useAdminCategories();
  const { data: overview } = useAdminOverview();
  const decide = useDecideModeration();
  const bulk = useBulkModeration();
  const invalidate = useInvalidateAdmin();

  const sorting = parseSortParam(sort, SORTABLE_COLUMNS) ?? { id: "createdAt", desc: true };

  const { data, isPending } = useAdminListings({
    q: q || undefined,
    status: status && status !== "all" ? (status as ListingStatus) : undefined,
    category: category ?? undefined,
    location: location ?? undefined,
    sortBy: sorting.id as "createdAt" | "riskScore" | "priceCents" | "viewsCount",
    sortDir: sorting.desc ? "desc" : "asc",
    page,
    pageSize: perPage,
  });

  // Gallery + attributes for the row sheet ride the public detail endpoint.
  const detail = useQuery({
    queryKey: ["admin", "listing-detail", activeListingId],
    queryFn: () => api.listings.get(activeListingId as string),
    enabled: activeListingId !== null,
  });

  const items = data?.items ?? [];
  const activeIndex = items.findIndex((row) => row.publicId === activeListingId);

  const stepListing = (direction: 1 | -1) => {
    if (items.length === 0) return;
    const next = Math.max(0, Math.min(items.length - 1, activeIndex + direction));
    setActiveListingId(items[next]?.publicId ?? null);
  };

  const closeSheet = () => {
    refocusRow(activeListingId);
    setActiveListingId(null);
  };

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

  const decideAction = (
    row: Pick<AdminListingSummary, "publicId">,
    action: "approve" | "flag" | "reject",
  ) => {
    decide.mutate(
      { id: row.publicId, body: { action } },
      {
        onSuccess: () => {
          toast.success(`${row.publicId} ${action}d`);
          invalidate([
            ["admin", "listings"],
            ["admin", "overview"],
          ]);
          void detail.refetch();
        },
        onError: (error: unknown) =>
          toast.error(error instanceof Error ? error.message : "Decision failed"),
      },
    );
  };

  const deleteListing = (row: Pick<AdminListingSummary, "publicId">) => {
    bulk.mutate([{ listingId: row.publicId, action: "delete" as const }], {
      onSuccess: (result) => {
        toast.success(`${row.publicId} deleted`);
        setActiveListingId(null);
        invalidate([
          ["admin", "listings"],
          ["admin", "overview"],
        ]);
        void result;
      },
      onError: (error: unknown) =>
        toast.error(error instanceof Error ? error.message : "Delete failed"),
    });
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
    {
      id: "inspect",
      header: "",
      enableHiding: false,
      cell: ({ row }) => (
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          aria-label={`Inspect ${row.original.publicId}`}
          onClick={() => setActiveListingId(row.original.publicId)}
        >
          <Eye aria-hidden="true" className="size-3.5" />
          Inspect
        </Button>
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

  const facets: AdminListingsResult["facets"] | undefined = data?.facets;

  return (
    <div>
      <AdminPageHeader
        title="All Inventory"
        description="Every listing across all statuses — faceted filters with live counts, saved sort order in the URL, and the inventory sheet for gallery, attributes, risk, and actions."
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
        data={items}
        isLoading={isPending}
        getRowId={(row) => row.publicId}
        onSelectionChange={setSelectedIds}
        onRowActivate={(rowId) => setActiveListingId(rowId)}
        pinnedEndColumnId="inspect"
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
          value: q ?? "",
          onChange: (value) => void patch({ q: value || null, page: null }),
          placeholder: "Search title or AD-ID…",
        }}
        facets={[
          {
            id: "status",
            label: "Status",
            value: status && status !== "all" ? status : undefined,
            options: STATUS_OPTIONS.map((option) => ({ label: option.label, value: option.value })),
            counts: facets?.status,
            onChange: (value) =>
              void patch({ status: (value as ListingStatus | null) ?? null, page: null }),
          },
          {
            id: "category",
            label: "Category",
            value: category ?? undefined,
            options: (categoriesData?.items ?? []).map((item) => ({
              label: item.name,
              value: item.slug,
            })),
            counts: facets?.category,
            onChange: (value) => void patch({ category: value ?? null, page: null }),
          },
          {
            id: "location",
            label: "Location",
            value: location ?? undefined,
            options: (overview?.cityLiquidity ?? []).map((city) => ({
              label: city.name,
              value: city.slug,
            })),
            counts: facets?.location,
            onChange: (value) => void patch({ location: value ?? null, page: null }),
          },
        ]}
        toolbarExtra={
          <select
            aria-label="Sort inventory"
            value={serializeSortParam(sorting) ?? "createdAt.desc"}
            onChange={(event) => void patch({ sort: event.target.value, page: null })}
            className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        }
        onReset={() => {
          void patch({ q: null, status: null, category: null, location: null, page: null });
        }}
        serverPagination={{
          page,
          pageSize: perPage,
          total: data?.total ?? 0,
          onPageChange: (next) => void patch({ page: next }),
          onPageSizeChange: (size) => void patch({ perPage: size, page: null }),
        }}
        emptyTitle="No listings match"
        emptyDescription="Adjust the filters or search for a different AD-ID."
      />

      {/* Inventory row sheet */}
      <DataTableSheet
        open={activeListingId !== null}
        onOpenChange={(open) => {
          if (!open) closeSheet();
        }}
        rowId={activeListingId}
        onStep={stepListing}
        hasPrev={activeIndex > 0 || page > 1}
        hasNext={activeIndex < items.length - 1}
        title={detail.data?.title ?? "Listing"}
        description={activeListingId}
        ariaLabel="Inventory inspector"
      >
        {detail.isPending ? (
          <p className="text-sm text-muted-foreground">Loading listing…</p>
        ) : detail.isError || !detail.data ? (
          <p className="text-sm text-destructive">Could not load this listing.</p>
        ) : (
          <ListingSheetBody
            listing={detail.data}
            onSpotlight={() => {
              const summary = items.find((row) => row.publicId === activeListingId);
              if (summary) toggleSpotlight(summary, Boolean(detail.data.featured));
            }}
            onApprove={() => decideAction(detail.data, "approve")}
            onFlag={() => decideAction(detail.data, "flag")}
            onDelete={() => deleteListing(detail.data)}
            busy={decide.isPending || bulk.isPending}
            currency={currency}
            rates={rates}
          />
        )}
      </DataTableSheet>
    </div>
  );
}

/** The inventory sheet body: gallery, attributes, price, seller, risk, actions. */
function ListingSheetBody({
  listing,
  onSpotlight,
  onApprove,
  onFlag,
  onDelete,
  busy,
  currency,
  rates,
}: Readonly<{
  listing: ListingDetail;
  onSpotlight: () => void;
  onApprove: () => void;
  onFlag: () => void;
  onDelete: () => void;
  busy: boolean;
  currency: string;
  rates: Record<string, number> | undefined;
}>) {
  const attributeEntries = Object.entries(listing.attributes ?? {}).filter(
    ([, value]) => value !== null && value !== undefined && value !== "",
  );

  return (
    <div className="space-y-4 text-sm">
      {/* Gallery */}
      {listing.images.length > 0 ? (
        <div className="grid grid-cols-2 gap-2">
          {listing.images.slice(0, 4).map((image) => (
            // biome-ignore lint/performance/noImgElement: admin sheet thumbnails use remote CDN urls with plain <img>
            <img
              key={`${image.url}-${image.position}`}
              src={image.url}
              alt={listing.title}
              loading="lazy"
              className="aspect-square w-full rounded-lg border border-border object-cover"
            />
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          No photos on this listing
        </div>
      )}

      {/* Price + status + risk */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display text-lg font-bold tabular-nums">
          {formatPrice(listing.priceCents, currency as "USD", rates)}
        </span>
        <Badge variant="outline" className="capitalize">
          {listing.status}
        </Badge>
        {listing.featured ? (
          <Badge variant="secondary" className="capitalize">
            <Star aria-hidden="true" className="mr-1 size-3" />
            {listing.featuredTier ?? "featured"}
          </Badge>
        ) : null}
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-xs font-bold tabular-nums",
            riskBadgeClass(listing.riskScore),
          )}
        >
          risk {listing.riskScore}
        </span>
      </div>

      {/* Dynamic attributes */}
      {attributeEntries.length > 0 ? (
        <section aria-label="Attributes" className="rounded-xl border border-border/60 p-3">
          <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Attributes
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            {attributeEntries.map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="text-muted-foreground capitalize">{key.replace(/_/g, " ")}</dt>
                <dd className="truncate font-medium">{String(value)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {/* Seller card */}
      <section aria-label="Seller" className="rounded-xl border border-border/60 p-3">
        <p className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Seller
        </p>
        <div className="flex items-center gap-2">
          <p className="font-medium">@{listing.seller?.handle ?? "removed"}</p>
          {listing.seller?.kycStatus === "verified" ? (
            <Badge
              variant="outline"
              className="border-emerald-500/40 bg-emerald-500/10 px-1.5 text-[10px] text-emerald-600 dark:text-emerald-400"
            >
              KYC
            </Badge>
          ) : null}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Trust {listing.seller?.trustScore ?? "—"} · views {listing.viewsCount}
        </p>
      </section>

      {/* Risk reasons */}
      {listing.riskReasons.length > 0 ? (
        <section
          aria-label="Risk reasons"
          className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3"
        >
          <p className="mb-1.5 text-xs font-semibold tracking-wide text-rose-500 uppercase">
            Risk signals
          </p>
          <ul className="list-disc space-y-0.5 pl-4 text-xs text-rose-600 dark:text-rose-400">
            {listing.riskReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* One-click actions */}
      <div className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="h-8 text-xs"
          disabled={busy}
          onClick={onSpotlight}
        >
          <Sparkles aria-hidden="true" className="size-3.5" />
          {listing.featured ? "Remove Spotlight" : "Spotlight"}
        </Button>
        <Button size="sm" className="h-8 text-xs" disabled={busy} onClick={onApprove}>
          <ListChecks aria-hidden="true" className="size-3.5" />
          Approve
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8 text-xs"
          disabled={busy}
          onClick={onFlag}
        >
          <Flag aria-hidden="true" className="size-3.5" />
          Flag
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-8 text-xs text-destructive hover:text-destructive"
          disabled={busy}
          onClick={onDelete}
        >
          <Trash2 aria-hidden="true" className="size-3.5" />
          Delete
        </Button>
      </div>
    </div>
  );
}
