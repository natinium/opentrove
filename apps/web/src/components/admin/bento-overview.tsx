"use client";

/**
 * `/admin` — Bento Overview: four KPI tiles (GMV in the active currency,
 * moderation SLA, boost revenue, KYC coverage), three live charts
 * (velocity area with metric/horizon toggles, status doughnut, inquiry
 * volume bars), the storefront announcement publisher, and the recent
 * audit feed.
 */
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Activity, BadgeCheck, DollarSign, ListChecks, Megaphone, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { OpsChart } from "@/components/admin/ops-chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldContent, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useAdminAuditLogs, useAdminOverview } from "@/hooks/api/admin";
import { useCurrencyRates } from "@/hooks/api/catalog";
import { usePreferences } from "@/hooks/use-preferences";
import { api } from "@/lib/api-client";
import { formatPrice, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

type VelocityMetric = "revenue" | "listings";
type VelocityHorizon = 7 | 30 | 90;

const STATUS_COLORS: Record<string, string> = {
  approved: "#10B981",
  pending: "#F59E0B",
  flagged: "#F43F5E",
  rejected: "#7548D2",
  sold: "#4F46E5",
  paused: "#261598",
  draft: "#94A3B8",
};

/** KPI tile shell. */
function KpiCard({
  title,
  icon: Icon,
  children,
  gradient = false,
}: Readonly<{
  title: string;
  icon: typeof DollarSign;
  children: React.ReactNode;
  gradient?: boolean;
}>) {
  return (
    <Card className={cn(gradient && "nebula-gradient border-white/10 text-indigo-100")}>
      <CardHeader className="pb-2">
        <CardDescription
          className={cn(
            "flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase",
            gradient ? "text-indigo-300/80" : undefined,
          )}
        >
          <Icon aria-hidden="true" className="size-3.5" />
          {title}
        </CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function BentoOverview() {
  const { data: overview, isPending, isError } = useAdminOverview();
  const { data: auditPage } = useAdminAuditLogs({ pageSize: 5 });
  const { currency } = usePreferences();
  const { data: ratesData } = useCurrencyRates();
  const rates = ratesData?.rates;
  const queryClient = useQueryClient();

  const [metric, setMetric] = useState<VelocityMetric>("revenue");
  const [horizon, setHorizon] = useState<VelocityHorizon>(30);

  const publishMutation = useMutation({
    mutationFn: (payload: { text: string; active: boolean }) =>
      api.admin.publishAnnouncement({
        text: payload.text.trim(),
        variant: "nebula",
        isActive: payload.active,
      }),
    onSuccess: (result) => {
      toast.success("Storefront banner published");
      queryClient.invalidateQueries({ queryKey: ["announcements"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "overview"] });
      void result;
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Publish failed"),
  });

  const velocity = overview?.velocity.slice(-horizon) ?? [];
  const velocityData =
    metric === "revenue"
      ? velocity.map((day) => day.revenueCents / 100)
      : velocity.map((day) => day.listings);
  const router = useRouter();
  const doughnut = overview?.statusBreakdown ?? [];
  const sparkWindow = overview?.velocity.slice(-7) ?? [];
  const sparkLabels = sparkWindow.map((day) => day.date.slice(5));

  return (
    <div>
      <AdminPageHeader
        title="Bento Overview"
        description="Platform-wide KPIs, marketplace velocity, moderation SLA, and the storefront notice banner — all live from Neon Postgres."
      />

      {/* KPI bento row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <KpiCard title="Active Inventory GMV" icon={DollarSign}>
          {isPending ? (
            <Skeleton className="h-8 w-32" />
          ) : (
            <>
              <p className="font-display text-2xl font-bold">
                {formatPrice(overview?.activeGmvCents ?? 0, currency, rates)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Approved + sold listings, {currency}
              </p>
            </>
          )}
        </KpiCard>

        <KpiCard title="Moderation Queue SLA" icon={ListChecks}>
          {isPending ? (
            <Skeleton className="h-8 w-32" />
          ) : (
            <>
              <p className="font-display text-2xl font-bold">
                {overview?.queueCount ?? 0} in queue
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Avg age {overview?.moderationSla.avgAgeHours ?? 0}h · oldest{" "}
                {overview?.moderationSla.oldestAgeHours ?? 0}h
              </p>
              {(overview?.moderationSla.pendingOver24h ?? 0) > 0 ? (
                <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {overview?.moderationSla.pendingOver24h} waiting over 24h — SLA breach
                </p>
              ) : null}
              <OpsChart
                kind="sparkline"
                ariaLabel="Daily new listing inflow, trailing seven days"
                height={36}
                labels={sparkLabels}
                series={[
                  { label: "New listings", data: sparkWindow.map((day) => day.listings), color: 1 },
                ]}
              />
            </>
          )}
        </KpiCard>

        <KpiCard title="Boost Revenue (30d)" icon={Activity}>
          {isPending ? (
            <Skeleton className="h-8 w-32" />
          ) : (
            <>
              <p className="font-display text-2xl font-bold">
                {formatPrice(overview?.boostRevenue["30d"] ?? 0, currency, rates)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                7d {formatPrice(overview?.boostRevenue["7d"] ?? 0, currency, rates)} · 90d{" "}
                {formatPrice(overview?.boostRevenue["90d"] ?? 0, currency, rates)}
              </p>
              <OpsChart
                kind="sparkline"
                ariaLabel="Daily boost revenue trend, trailing seven days"
                height={36}
                labels={sparkLabels}
                series={[
                  {
                    label: "Boost revenue",
                    data: sparkWindow.map((day) => day.revenueCents / 100),
                    color: 3,
                  },
                ]}
              />
            </>
          )}
        </KpiCard>

        <KpiCard title="KYC Verified Sellers" icon={BadgeCheck} gradient>
          {isPending ? (
            <Skeleton className="h-8 w-24 bg-white/10" />
          ) : (
            <>
              <p className="font-display text-2xl font-bold text-white">
                {Math.round((overview?.kycVerifiedRatio ?? 0) * 100)}%
              </p>
              <p className="mt-1 text-xs text-indigo-300/80">
                Verified sellers raise listing trust floors platform-wide
              </p>
            </>
          )}
        </KpiCard>
      </div>

      {/* Charts row */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-2">
              <span>Marketplace Velocity</span>
              <span className="flex items-center gap-1">
                {(["revenue", "listings"] as const).map((option) => (
                  <Button
                    key={option}
                    size="sm"
                    variant={metric === option ? "default" : "ghost"}
                    className="h-7"
                    onClick={() => setMetric(option)}
                  >
                    {option === "revenue" ? "Revenue" : "Listings"}
                  </Button>
                ))}
                <span className="mx-1 text-border" aria-hidden="true">
                  |
                </span>
                {([7, 30, 90] as const).map((option) => (
                  <Button
                    key={option}
                    size="sm"
                    variant={horizon === option ? "default" : "ghost"}
                    className="h-7"
                    onClick={() => setHorizon(option)}
                  >
                    {option}D
                  </Button>
                ))}
              </span>
            </CardTitle>
            <CardDescription>
              {metric === "revenue" ? "Daily boost revenue" : "Daily new listings"} over the
              trailing {horizon} days
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isPending ? (
              <Skeleton className="h-[260px] w-full" />
            ) : isError ? null : (
              <OpsChart
                kind="area"
                ariaLabel={`Marketplace ${metric} over the last ${horizon} days`}
                height={260}
                labels={velocity.map((day) => day.date.slice(5))}
                series={[
                  {
                    label: metric === "revenue" ? `Revenue (${currency})` : "New listings",
                    data: velocityData,
                    color: metric === "revenue" ? 1 : 3,
                  },
                ]}
                formatValue={(value) =>
                  metric === "revenue"
                    ? formatPrice(Math.round(value * 100), currency, rates)
                    : String(Math.round(value))
                }
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Listing Status Split</CardTitle>
            <CardDescription>Live counts across every listing</CardDescription>
          </CardHeader>
          <CardContent>
            {isPending ? (
              <Skeleton className="h-[260px] w-full" />
            ) : (
              <OpsChart
                kind="doughnut"
                ariaLabel="Listing status distribution — select a sector to filter the tables"
                height={260}
                labels={doughnut.map((row) => row.status)}
                series={[
                  {
                    label: "Listings",
                    data: doughnut.map((row) => row.count),
                    color: 1,
                  },
                ]}
                sliceColors={doughnut.map((row) => STATUS_COLORS[row.status] ?? "#94A3B8")}
                onSelect={(index, label) => {
                  // 9C-7: status sector drilldown — queue statuses go to the
                  // moderation queue, everything else to the inventory table.
                  const status = doughnut[index]?.status ?? label;
                  if (status === "pending" || status === "flagged") {
                    router.push(`/admin/moderation?status=${status}`);
                  } else {
                    router.push(`/admin/listings?status=${status}`);
                  }
                }}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Activity + publisher row */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Activity & Inquiry Volume</CardTitle>
            <CardDescription>Daily conversation messages and new listings</CardDescription>
          </CardHeader>
          <CardContent>
            {isPending ? (
              <Skeleton className="h-[240px] w-full" />
            ) : (
              <OpsChart
                kind="bar"
                ariaLabel="Daily inquiry messages and new listings"
                height={240}
                labels={velocity.map((day) => day.date.slice(5))}
                series={[
                  {
                    label: "Inquiries",
                    data: velocity.map((day) => day.inquiries),
                    color: 2,
                  },
                  {
                    label: "New listings",
                    data: velocity.map((day) => day.listings),
                    color: 4,
                    dashed: true,
                  },
                ]}
              />
            )}
          </CardContent>
        </Card>

        <Card className="nebula-gradient border-white/10">
          <CardHeader>
            <CardTitle className="text-white">Storefront Notice Banner</CardTitle>
            <CardDescription className="text-indigo-300/80">
              Publishes the announcement strip on <span className="font-mono">/</span> instantly
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <AnnouncementForm
              isPending={publishMutation.isPending}
              onSubmit={(value) =>
                publishMutation.mutate({ text: value.text, active: value.active })
              }
            />
          </CardContent>
        </Card>
      </div>

      {/* Recent audit feed */}
      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="size-4 text-emerald-500" />
              Recent Audit Feed
            </span>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/audit-logs">View all</Link>
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-border">
            {(auditPage?.items ?? []).map((event) => (
              <li key={event.id} className="flex items-center gap-3 py-2.5 text-sm">
                <Badge variant="outline" className="shrink-0 font-mono text-[10px] uppercase">
                  {event.stream}
                </Badge>
                <span className="min-w-0 flex-1 truncate">{event.summary}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {timeAgo(event.createdAt)}
                </span>
              </li>
            ))}
            {!auditPage || auditPage.items.length === 0 ? (
              <li className="py-6 text-center text-sm text-muted-foreground">
                No audit events yet
              </li>
            ) : null}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

/** Announcement publisher form (TanStack Form v1 + Zod 4 + `<Field>`). */
function AnnouncementForm({
  isPending,
  onSubmit,
}: Readonly<{
  isPending: boolean;
  onSubmit: (value: { text: string; active: boolean }) => void;
}>) {
  const announceSchema = z.object({
    text: z.string().trim().min(4, "Write at least 4 characters").max(280),
    active: z.boolean(),
  });
  const form = useForm({
    defaultValues: { text: "", active: true },
    validators: { onSubmit: announceSchema },
    onSubmit: ({ value }) => onSubmit({ text: value.text.trim(), active: value.active }),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="space-y-3"
    >
      <form.Field name="text">
        {(field) => (
          <Field data-invalid={!field.state.meta.isValid || undefined}>
            <FieldContent>
              <Input
                id="announcement-text"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="e.g. Safepay escrow beta is live in Addis Ababa"
                aria-label="Announcement text"
                maxLength={280}
                className="border-white/20 bg-white/10 text-white placeholder:text-indigo-300/50"
                aria-invalid={!field.state.meta.isValid || undefined}
              />
              <FieldError errors={field.state.meta.errors} className="text-rose-200" />
            </FieldContent>
          </Field>
        )}
      </form.Field>
      <form.Field name="active">
        {(field) => (
          <div className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2">
            <span className="text-sm text-indigo-100/80">Active immediately</span>
            <Switch
              checked={field.state.value}
              onCheckedChange={(checked) => field.handleChange(checked === true)}
              aria-label="Publish as active"
            />
          </div>
        )}
      </form.Field>
      <Button className="w-full" type="submit" disabled={isPending}>
        <Megaphone aria-hidden="true" className="size-4" />
        {isPending ? "Publishing…" : "Publish"}
      </Button>
    </form>
  );
}
