"use client";

import type { AdminTransactionRecord } from "@opentrove/client";
import { Sparkles, Star, Store } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
/**
 * `/admin/transactions` — Promotions & Billing Ledger: the three boost
 * tier summary cards plus the full paid/pending ledger table (TX-ID,
 * AD-ID, seller, package, amount in the active currency, timestamp,
 * status).
 */
import type { AdminTableColumnDef } from "@/components/admin/admin-data-table";
import { AdminDataTable } from "@/components/admin/admin-data-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAdminTransactions } from "@/hooks/api/admin";
import { useCurrencyRates } from "@/hooks/api/catalog";
import { usePreferences } from "@/hooks/use-preferences";
import { formatPrice, timeAgo } from "@/lib/format";
import { transactionsTableParsers, useAdminTableState } from "@/lib/table-url-state";

const TIERS = [
  {
    key: "standard",
    title: "Standard Organic",
    description: "Free organic placement",
    icon: Store,
  },
  {
    key: "featured",
    title: "Featured 7d",
    description: "$9 boost · 7-day rail placement",
    icon: Star,
  },
  {
    key: "spotlight",
    title: "Spotlight Hero",
    description: "$24 boost · hero spotlight slot",
    icon: Sparkles,
  },
] as const;

export function TransactionsView() {
  const { currency } = usePreferences();
  const { data: ratesData } = useCurrencyRates();
  const rates = ratesData?.rates;
  const [tableState, patch] = useAdminTableState(transactionsTableParsers);
  const { tier, status, page } = tableState;

  const { data, isPending } = useAdminTransactions({
    tier: tier ?? undefined,
    status: status ?? undefined,
    page,
    pageSize: 10,
  });

  // Summary aggregation (dev-scale ledger fits one page).
  const summary = useAdminTransactions({ page: 1, pageSize: 100 });
  const tierStats = TIERS.map((meta) => {
    const rows = (summary.data?.items ?? []).filter(
      (row) => row.tier === meta.key && row.status === "paid",
    );
    return {
      ...meta,
      count: rows.length,
      revenue: rows.reduce((total, row) => total + row.amountCents, 0),
    };
  });

  const columns: AdminTableColumnDef<AdminTransactionRecord>[] = [
    {
      accessorKey: "publicId",
      header: "Transaction",
      enableHiding: false,
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold">{row.original.publicId}</span>
      ),
    },
    {
      accessorKey: "listingPublicId",
      header: "Listing",
      cell: ({ row }) =>
        row.original.listingPublicId ? (
          <Link
            href={`/listings/${row.original.listingPublicId}`}
            target="_blank"
            className="font-mono text-xs hover:underline"
          >
            {row.original.listingPublicId}
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      accessorKey: "userHandle",
      header: "Seller",
      cell: ({ row }) => <span className="text-sm">@{row.original.userHandle ?? "—"}</span>,
    },
    {
      accessorKey: "tier",
      header: "Package",
      cell: ({ row }) => (
        <Badge variant="outline" className="capitalize">
          {row.original.tier}
        </Badge>
      ),
    },
    {
      accessorKey: "amountCents",
      header: "Amount",
      cell: ({ row }) => (
        <span className="text-sm font-semibold tabular-nums">
          {formatPrice(row.original.amountCents, currency, rates)}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge
          variant={row.original.status === "paid" ? "secondary" : "outline"}
          className={
            row.original.status === "paid"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : undefined
          }
        >
          {row.original.status}
        </Badge>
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
        title="Billing Ledger"
        description="Boost revenue across the three placement tiers, with the full transaction ledger behind them."
      />

      <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        {tierStats.map((stat) => (
          <Card key={stat.key}>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase">
                <stat.icon aria-hidden="true" className="size-3.5" />
                {stat.title}
              </CardDescription>
              <CardTitle className="font-display text-2xl font-bold">
                {formatPrice(stat.revenue, currency, rates)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                {stat.count} paid boost{stat.count === 1 ? "" : "s"} · {stat.description}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <AdminDataTable
        ariaLabel="Billing ledger"
        columns={columns}
        data={data?.items ?? []}
        isLoading={isPending}
        facets={[
          {
            id: "tier",
            label: "Package",
            value: tier ?? undefined,
            options: TIERS.map((meta) => ({ label: meta.title, value: meta.key })),
            onChange: (value) => {
              void patch({
                tier: (value as (typeof TIERS)[number]["key"] | null) ?? null,
                page: null,
              });
            },
          },
          {
            id: "status",
            label: "Status",
            value: status ?? undefined,
            options: [
              { label: "Paid", value: "paid" },
              { label: "Pending", value: "pending" },
              { label: "Refunded", value: "refunded" },
              { label: "Failed", value: "failed" },
            ],
            onChange: (value) => {
              void patch({
                status: (value as "pending" | "paid" | "refunded" | "failed" | null) ?? null,
                page: null,
              });
            },
          },
        ]}
        onReset={() => {
          void patch({ tier: null, status: null, page: null });
        }}
        serverPagination={{
          page,
          pageSize: 10,
          total: data?.total ?? 0,
          onPageChange: (next) => void patch({ page: next }),
        }}
        emptyTitle="No transactions"
        emptyDescription="Boost payments will appear here."
      />
    </div>
  );
}
