"use client";

/**
 * `/admin/analytics` — Live Analytics: regional city liquidity progress
 * bars with per-location GMV, category share bars with counts and GMV,
 * and the moderation SLA + risk score distribution.
 */
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { ChartCanvas } from "@/components/admin/chart-canvas";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminOverview } from "@/hooks/api/admin";
import { useCurrencyRates } from "@/hooks/api/catalog";
import { usePreferences } from "@/hooks/use-preferences";
import { formatPrice } from "@/lib/format";

const RISK_COLORS = ["#10B981", "#4F46E5", "#F59E0B", "#F43F5E", "#261598"];

export function AnalyticsView() {
  const { data: overview, isPending } = useAdminOverview();
  const { currency } = usePreferences();
  const { data: ratesData } = useCurrencyRates();
  const rates = ratesData?.rates;

  const cities = overview?.cityLiquidity ?? [];
  const categories = overview?.categoryShares ?? [];
  const maxCityCount = Math.max(1, ...cities.map((city) => city.count));
  const maxCategoryCount = Math.max(1, ...categories.map((category) => category.count));

  return (
    <div>
      <AdminPageHeader
        title="Live Analytics"
        description="Regional liquidity, category performance, moderation SLA, and the risk score distribution — recomputed in SQL on every load."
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

        {/* Risk distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Risk Score Distribution</CardTitle>
            <CardDescription>Trust-engine scores across all listings</CardDescription>
          </CardHeader>
          <CardContent>
            {isPending ? (
              <Skeleton className="h-[240px] w-full" />
            ) : (
              <ChartCanvas
                kind="bar"
                ariaLabel="Risk score distribution histogram"
                height={240}
                labels={(overview?.riskDistribution ?? []).map((row) => row.bucket)}
                datasets={[
                  {
                    label: "Listings",
                    data: (overview?.riskDistribution ?? []).map((row) => row.count),
                    colors: RISK_COLORS,
                  },
                ]}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
