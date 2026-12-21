"use client";

/**
 * `/admin/analytics` — Live Analytics (Phase 9C): regional city liquidity
 * progress bars with per-location GMV, category share bars, the moderation
 * SLA trio plus a **queue wait-time chart**, and the risk score histogram
 * — now TanStack Charts SVG with `onSelect` drilldowns: clicking a risk
 * bucket navigates to `/admin/moderation?minRisk=…&maxRisk=…` via nuqs.
 */
import { useRouter } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { OpsChart } from "@/components/admin/ops-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminOverview } from "@/hooks/api/admin";
import { useCurrencyRates } from "@/hooks/api/catalog";
import { usePreferences } from "@/hooks/use-preferences";
import { formatPrice } from "@/lib/format";

export function AnalyticsView() {
  const { data: overview, isPending } = useAdminOverview();
  const { currency } = usePreferences();
  const { data: ratesData } = useCurrencyRates();
  const rates = ratesData?.rates;
  const router = useRouter();

  const cities = overview?.cityLiquidity ?? [];
  const categories = overview?.categoryShares ?? [];
  const maxCityCount = Math.max(1, ...cities.map((city) => city.count));
  const maxCategoryCount = Math.max(1, ...categories.map((category) => category.count));

  // Risk buckets: fixed 5-band histogram; drill straight into the queue.
  const riskRows = overview?.riskDistribution ?? [];
  const riskBounds = [
    [0, 19],
    [20, 39],
    [40, 59],
    [60, 79],
    [80, 100],
  ] as const;

  return (
    <div>
      <AdminPageHeader
        title="Live Analytics"
        description="Regional liquidity, category performance, moderation SLA with queue wait times, and the risk score distribution — recomputed in SQL on every load. Click a risk bucket to open that slice of the moderation queue."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* City liquidity */}
        <Card>
          <CardHeader>
            <CardTitle>Regional City Liquidity</CardTitle>
            <CardDescription>Active listings and GMV per location</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isPending ? (
              <Skeleton className="h-40 w-full" />
            ) : cities.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No active listings yet
              </p>
            ) : (
              cities.map((city) => (
                <div key={city.slug}>
                  <div className="mb-1 flex items-baseline justify-between text-sm">
                    <span className="font-medium">{city.name}</span>
                    <span className="text-muted-foreground">
                      {city.count} listings · {formatPrice(city.gmvCents, currency, rates)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="royal-gradient h-full rounded-full"
                      style={{ width: `${(city.count / maxCityCount) * 100}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Category share */}
        <Card>
          <CardHeader>
            <CardTitle>Category Share</CardTitle>
            <CardDescription>Active listings and GMV per category</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isPending ? (
              <Skeleton className="h-40 w-full" />
            ) : categories.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No active listings yet
              </p>
            ) : (
              categories.slice(0, 8).map((category) => (
                <div key={category.slug}>
                  <div className="mb-1 flex items-baseline justify-between text-sm">
                    <span className="font-medium">{category.name}</span>
                    <span className="text-muted-foreground">
                      {category.count} listings · {formatPrice(category.gmvCents, currency, rates)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="aurora-gradient h-full rounded-full"
                      style={{ width: `${(category.count / maxCategoryCount) * 100}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Moderation SLA */}
        <Card>
          <CardHeader>
            <CardTitle>Moderation SLA</CardTitle>
            <CardDescription>Pending + flagged queue ages in hours</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-3">
            {isPending ? (
              <Skeleton className="h-16 w-full" />
            ) : (
              <>
                <div className="rounded-xl border border-border p-4">
                  <p className="font-display text-2xl font-bold">
                    {overview?.moderationSla.depth ?? 0}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Queue depth</p>
                </div>
                <div className="rounded-xl border border-border p-4">
                  <p className="font-display text-2xl font-bold">
                    {overview?.moderationSla.avgAgeHours ?? 0}h
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Average age</p>
                </div>
                <div className="rounded-xl border border-border p-4">
                  <p className="font-display text-2xl font-bold">
                    {overview?.moderationSla.oldestAgeHours ?? 0}h
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Oldest item</p>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Queue wait-time bands (SLA aging) */}
        <Card>
          <CardHeader>
            <CardTitle>Queue Wait Times</CardTitle>
            <CardDescription>How long pending and flagged items have been waiting</CardDescription>
          </CardHeader>
          <CardContent>
            {isPending ? (
              <Skeleton className="h-[200px] w-full" />
            ) : (
              <OpsChart
                kind="bar"
                ariaLabel="Moderation queue items by wait time band"
                height={200}
                labels={["<1h", "1-4h", "4-12h", "12-24h", ">24h"]}
                series={[
                  {
                    label: "Waiting items",
                    data: overview?.moderationSla.waitBands ?? [0, 0, 0, 0, 0],
                    color: 2,
                  },
                ]}
                formatValue={(value) => String(Math.round(value))}
              />
            )}
          </CardContent>
        </Card>

        {/* Risk distribution with drilldown */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Risk Score Distribution</CardTitle>
            <CardDescription>
              Trust-engine scores across all listings — click a bucket to triage that band in the
              moderation queue
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isPending ? (
              <Skeleton className="h-[240px] w-full" />
            ) : (
              <OpsChart
                kind="bar"
                ariaLabel="Risk score distribution histogram with drilldown"
                height={240}
                labels={riskRows.map((row) => row.bucket)}
                series={[
                  {
                    label: "Listings",
                    data: riskRows.map((row) => row.count),
                    color: 1,
                  },
                ]}
                onSelect={(index) => {
                  const bounds = riskBounds[index];
                  if (!bounds) return;
                  router.push(`/admin/moderation?minRisk=${bounds[0]}&maxRisk=${bounds[1]}`);
                }}
                fallbackLabel="Risk score distribution"
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
