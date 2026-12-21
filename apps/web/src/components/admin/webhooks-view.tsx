"use client";

/**
 * `/admin/webhooks` — API & Webhooks (Phase 9C). The card grid became an
 * `AdminDataTable` over strict `nuqs` state (`?active=&event=`) with a
 * Success-Rate stat card. Clicking a webhook opens the `DataTableSheet`
 * delivery inspector: paginated `webhook_deliveries` ledger (attempt,
 * ok, statusCode, latencyMs, expandable payload/response) and **1-click
 * Retry** — which re-signs the stored payload server-side and records a
 * new attempt. Registration, ping, toggle, and delete are unchanged.
 */
import type {
  WebhookDeliveriesResult,
  WebhookDeliveryRecord,
  WebhookEventName,
  WebhookRecord,
} from "@opentrove/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Activity,
  ChevronDown,
  Plus,
  Radio,
  RefreshCw,
  SearchX,
  Trash2,
  Webhook as WebhookIcon,
  XCircle,
} from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AdminDataTable, type AdminTableColumnDef } from "@/components/admin/admin-data-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { DataTableSheet } from "@/components/admin/data-table-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAdminWebhooks, useInvalidateAdmin } from "@/hooks/api/admin";
import { api } from "@/lib/api-client";
import { timeAgo } from "@/lib/format";
import { useAdminTableState, webhooksTableParsers } from "@/lib/table-url-state";
import { cn } from "@/lib/utils";

const ALL_EVENTS: WebhookEventName[] = [
  "listing.created",
  "listing.flagged",
  "listing.moderated",
  "boost.paid",
  "report.created",
  "kyc.verified",
];

const EVENT_FILTER_OPTIONS = ALL_EVENTS.map((name) => ({ label: name, value: name }));

/** Formats 0-1 as a percent string. */
function percent(rate: number): string {
  return `${Math.round(rate * 1000) / 10}%`;
}

export function WebhooksView() {
  const { data: webhooks, isPending } = useAdminWebhooks();
  const invalidate = useInvalidateAdmin();
  const [createOpen, setCreateOpen] = useState(false);
  const [activeWebhookId, setActiveWebhookId] = useState<string | null>(null);
  // URL-persisted quick filters over the fetched endpoint list.
  const [filterState, patchFilter] = useAdminTableState(webhooksTableParsers);
  const { active, event } = filterState;

  const visibleWebhooks = (webhooks ?? []).filter((webhook) => {
    if (active !== null && webhook.isActive !== active) return false;
    if (event && !webhook.events.includes(event as WebhookEventName)) return false;
    return true;
  });

  const activeIndex = activeWebhookId
    ? (webhooks ?? []).findIndex((webhook) => webhook.id === activeWebhookId)
    : -1;
  const stepWebhook = useCallback(
    (direction: 1 | -1) => {
      if (activeIndex < 0) return;
      const list = webhooks ?? [];
      const next = Math.max(0, Math.min(list.length - 1, activeIndex + direction));
      setActiveWebhookId(list[next]?.id ?? null);
    },
    [activeIndex, webhooks],
  );

  const createMutation = useMutation({
    mutationFn: (payload: { url: string; events: WebhookEventName[] }) =>
      api.admin.createWebhook({ url: payload.url.trim(), events: payload.events, isActive: true }),
    onSuccess: (record) => {
      toast.success(`Webhook ${record.publicId} registered`);
      setCreateOpen(false);
      invalidate([["admin", "webhooks"]]);
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Registration failed"),
  });

  const toggleMutation = useMutation({
    mutationFn: (webhook: WebhookRecord) =>
      api.admin.updateWebhook(webhook.id, { isActive: !webhook.isActive }),
    onSuccess: (record) => {
      invalidate([["admin", "webhooks"]]);
      toast.success(`${record.publicId} ${record.isActive ? "activated" : "paused"}`);
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Toggle failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: (webhook: WebhookRecord) => api.admin.deleteWebhook(webhook.id),
    onSuccess: (result) => {
      invalidate([["admin", "webhooks"]]);
      setActiveWebhookId(null);
      toast.success(`Webhook ${result.id} deleted`);
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Delete failed"),
  });

  const _pingMutation = useMutation({
    mutationFn: async (webhook: WebhookRecord) => {
      const started = performance.now();
      const result = await api.admin.pingWebhook(webhook.id);
      const elapsed = Math.round(performance.now() - started);
      return { result, elapsed };
    },
    onSuccess: ({ result, elapsed }) => {
      if (result.ok) {
        toast.success(`Ping delivered — HTTP ${result.statusCode ?? 200} in ${elapsed} ms`);
      } else {
        toast.error(
          `Ping failed in ${elapsed} ms: ${result.error ?? `HTTP ${result.statusCode ?? "unreachable"}`}`,
        );
      }
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Ping failed"),
  });

  const columns: AdminTableColumnDef<WebhookRecord>[] = [
    {
      accessorKey: "publicId",
      header: "Endpoint",
      enableHiding: false,
      cell: ({ row }) => (
        <div className="min-w-52">
          <span className="flex items-center gap-1.5 font-mono text-xs font-semibold">
            <Radio aria-hidden="true" className="size-3.5 text-indigo-500" />
            {row.original.publicId}
          </span>
          <p className="mt-0.5 max-w-64 truncate font-mono text-[11px] text-muted-foreground">
            {row.original.url}
          </p>
        </div>
      ),
    },
    {
      accessorKey: "events",
      header: "Events",
      cell: ({ row }) => (
        <div className="flex max-w-56 flex-wrap gap-1">
          {row.original.events.map((name) => (
            <Badge key={name} variant="secondary" className="font-mono text-[10px]">
              {name}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      accessorKey: "deliveriesCount",
      header: "Delivered",
      cell: ({ row }) => (
        <span className="flex items-center gap-1.5 text-sm tabular-nums">
          <Activity aria-hidden="true" className="size-3.5 text-muted-foreground" />
          {row.original.deliveriesCount}
        </span>
      ),
    },
    {
      accessorKey: "lastDeliveredAt",
      header: "Last delivery",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {row.original.lastDeliveredAt ? timeAgo(row.original.lastDeliveredAt) : "never"}
        </span>
      ),
    },
    {
      accessorKey: "isActive",
      header: "Active",
      cell: ({ row }) => (
        <Switch
          checked={row.original.isActive}
          onCheckedChange={() => toggleMutation.mutate(row.original)}
          aria-label={`Toggle ${row.original.publicId}`}
        />
      ),
    },
    {
      id: "inspect",
      header: "",
      enableHiding: false,
      cell: ({ row }) => (
        <Button
          size="sm"
          variant={activeWebhookId === row.original.id ? "default" : "outline"}
          className="h-7"
          aria-label={`Inspect ${row.original.publicId} deliveries`}
          onClick={() =>
            setActiveWebhookId(activeWebhookId === row.original.id ? null : row.original.id)
          }
        >
          Deliveries
        </Button>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="API & Webhooks"
        description="Register HMAC-SHA256 signed webhook endpoints for the six platform lifecycle events, inspect every delivery attempt in the ledger, and retry failures with one click."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden="true" className="size-4" />
            Register Webhook
          </Button>
        }
      />

      {/* Success-rate stat card (sparkline lands with the TanStack Charts migration). */}
      <DeliveryStatsCard webhooks={webhooks ?? []} />

      <AdminDataTable
        ariaLabel="Webhook endpoints"
        columns={columns}
        data={visibleWebhooks}
        isLoading={isPending}
        getRowId={(row) => row.id}
        onRowActivate={(rowId) => setActiveWebhookId(rowId)}
        pinnedEndColumnId="inspect"
        facets={[
          {
            id: "active",
            label: "State",
            value: active === null ? undefined : active ? "true" : "false",
            options: [
              { label: "Active", value: "true" },
              { label: "Paused", value: "false" },
            ],
            onChange: (value) =>
              void patchFilter({
                active: value === null ? null : value === "true",
              }),
          },
          {
            id: "event",
            label: "Event",
            value: event ?? undefined,
            options: EVENT_FILTER_OPTIONS,
            onChange: (value) => void patchFilter({ event: (value as string | null) ?? null }),
          },
        ]}
        onReset={() => {
          void patchFilter({ active: null, event: null });
        }}
        emptyTitle="No webhooks match"
        emptyDescription="Register an endpoint to receive signed platform events."
      />

      {visibleWebhooks.length === 0 && (active !== null || event !== null) && !isPending ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <SearchX aria-hidden="true" className="size-4" />
          No endpoint matches the current facet filters.
        </p>
      ) : null}

      {/* Delivery inspector sheet */}
      <DataTableSheet
        open={activeWebhookId !== null}
        onOpenChange={(open) => {
          if (!open) setActiveWebhookId(null);
        }}
        rowId={activeWebhookId}
        onStep={stepWebhook}
        hasPrev={activeIndex > 0}
        hasNext={activeIndex >= 0 && activeIndex < (webhooks ?? []).length - 1}
        title={
          (webhooks ?? []).find((webhook) => webhook.id === activeWebhookId)?.publicId ?? "Webhook"
        }
        description={(webhooks ?? []).find((webhook) => webhook.id === activeWebhookId)?.url}
        ariaLabel="Webhook delivery inspector"
      >
        {activeWebhookId ? (
          <DeliveryInspector
            webhook={(webhooks ?? []).find((webhook) => webhook.id === activeWebhookId) ?? null}
            onDelete={() => {
              const webhook = (webhooks ?? []).find((row) => row.id === activeWebhookId);
              if (webhook) deleteMutation.mutate(webhook);
            }}
            busy={deleteMutation.isPending}
          />
        ) : null}
      </DataTableSheet>

      {/* Register dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register a webhook</DialogTitle>
            <DialogDescription>
              Deliveries are signed with `X-OpenTrove-Signature` (HMAC-SHA256) using the generated
              secret.
            </DialogDescription>
          </DialogHeader>
          <RegisterWebhookForm
            isPending={createMutation.isPending}
            onSubmit={(value) => {
              createMutation.mutate({
                url: value.url,
                events: value.events as WebhookEventName[],
              });
            }}
            onCancel={() => setCreateOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Success-rate chips per webhook — one child component per query (hooks-safe). */
function DeliveryStatsCard({ webhooks }: Readonly<{ webhooks: WebhookRecord[] }>) {
  const activeCount = webhooks.filter((hook) => hook.isActive).length;
  return (
    <div className="mb-4 grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardDescription className="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase">
            <WebhookIcon aria-hidden="true" className="size-3.5" />
            Webhook Fleet
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="font-display text-2xl font-bold tabular-nums">{webhooks.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {activeCount} active · {webhooks.length - activeCount} paused — open a row for the full
            attempt ledger and 1-click retries
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardDescription className="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase">
            <Activity aria-hidden="true" className="size-3.5" />
            Delivery Success Rate
          </CardDescription>
        </CardHeader>
        <CardContent>
          {webhooks.length === 0 ? (
            <p className="text-sm text-muted-foreground">No endpoints registered yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {webhooks.slice(0, 4).map((hook) => (
                <WebhookRateChip key={hook.id} publicId={hook.publicId} id={hook.id} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** One webhook's success-rate chip (own `useQuery`, hooks-safe). */
function WebhookRateChip({ publicId, id }: Readonly<{ publicId: string; id: string }>) {
  const query = useQuery({
    queryKey: ["admin", "webhook-deliveries", id, 1],
    queryFn: () => api.admin.webhookDeliveries(id, { page: 1, pageSize: 1 }),
  });
  const summary = query.data?.summary;
  return (
    <div className="rounded-xl border border-border px-3 py-2">
      <p className="font-mono text-xs font-semibold">{publicId}</p>
      <p className="mt-0.5 text-sm font-bold tabular-nums">
        {summary ? percent(summary.successRate) : "—"}
      </p>
      <p className="text-[11px] text-muted-foreground tabular-nums">
        {summary?.successful ?? 0} ok · {summary?.failed ?? 0} failed
      </p>
    </div>
  );
}

/** Status pill for one ledger row. */
function DeliveryStatusBadge({ delivery }: Readonly<{ delivery: WebhookDeliveryRecord }>) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
        delivery.ok
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          : "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
      )}
    >
      {delivery.ok ? "200 OK" : `failed${delivery.statusCode ? ` ${delivery.statusCode}` : ""}`}
      {delivery.attempt > 1 ? (
        <span className="font-mono text-[10px] opacity-70">· attempt {delivery.attempt}</span>
      ) : null}
    </span>
  );
}

/** Paginated ledger + payload inspector + 1-click retry for one webhook. */
function DeliveryInspector({
  webhook,
  onDelete,
  busy,
}: Readonly<{
  webhook: WebhookRecord | null;
  onDelete: () => void;
  busy: boolean;
}>) {
  const [page, setPage] = useState(1);
  const invalidate = useInvalidateAdmin();
  const deliveries = useQuery({
    queryKey: ["admin", "webhook-deliveries", webhook?.id, page],
    queryFn: () => api.admin.webhookDeliveries(webhook?.id ?? "", { page, pageSize: 8 }),
    enabled: Boolean(webhook),
  });

  const retryMutation = useMutation({
    mutationFn: (delivery: WebhookDeliveryRecord) =>
      api.admin.retryWebhookDelivery(webhook?.id ?? "", delivery.id),
    onSuccess: (result) => {
      invalidate([["admin", "webhooks"]]);
      if (result.ok) {
        toast.success(
          `Retry delivered — HTTP ${result.statusCode ?? 200} (attempt ${result.delivery.attempt})`,
        );
      } else {
        toast.error(
          `Retry failed — HTTP ${result.statusCode ?? "unreachable"} (attempt ${result.delivery.attempt})`,
        );
      }
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Retry failed"),
  });

  if (!webhook) {
    return <p className="text-sm text-muted-foreground">Webhook not found.</p>;
  }

  const summary: WebhookDeliveriesResult["summary"] | undefined = deliveries.data?.summary;
  const items = deliveries.data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((deliveries.data?.total ?? 0) / 8));

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-border p-3">
          <p className="font-display text-lg font-bold tabular-nums">
            {summary ? percent(summary.successRate) : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Success rate</p>
        </div>
        <div className="rounded-xl border border-border p-3">
          <p className="font-display text-lg font-bold tabular-nums">{summary?.successful ?? 0}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Delivered</p>
        </div>
        <div className="rounded-xl border border-border p-3">
          <p className="font-display text-lg font-bold tabular-nums text-rose-500">
            {summary?.failed ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Failed</p>
        </div>
      </div>

      {/* Ledger */}
      <div className="space-y-2">
        {deliveries.isPending ? (
          <p className="py-4 text-center text-sm text-muted-foreground">Loading ledger…</p>
        ) : items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No deliveries recorded yet — send a ping or wait for the next platform event.
          </p>
        ) : (
          items.map((delivery) => (
            <details
              key={delivery.id}
              className="group rounded-xl border border-border open:bg-muted/30"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-3">
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="flex items-center gap-2">
                    <DeliveryStatusBadge delivery={delivery} />
                    <span className="truncate font-mono text-[11px] text-muted-foreground">
                      {delivery.event}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    {delivery.latencyMs !== null ? `${delivery.latencyMs} ms` : "timeout"} ·{" "}
                    {timeAgo(delivery.createdAt)}
                    {delivery.errorText ? (
                      <span className="inline-flex min-w-0 items-center gap-1 text-rose-500">
                        <XCircle aria-hidden="true" className="size-3 shrink-0" />
                        <span className="truncate">{delivery.errorText}</span>
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    disabled={retryMutation.isPending}
                    onClick={(clickEvent) => {
                      clickEvent.preventDefault();
                      clickEvent.stopPropagation();
                      retryMutation.mutate(delivery);
                    }}
                    aria-label={`Retry ${delivery.event} attempt ${delivery.attempt}`}
                  >
                    <RefreshCw
                      aria-hidden="true"
                      className={cn("size-3", retryMutation.isPending && "animate-spin")}
                    />
                    Retry
                  </Button>
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  />
                </span>
              </summary>
              <div className="space-y-2 border-t border-border px-3 py-2">
                <div>
                  <p className="mb-1 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                    Signed request payload
                  </p>
                  <pre className="max-h-40 overflow-auto rounded-lg bg-muted p-2 font-mono text-[11px] leading-relaxed">
                    {JSON.stringify(delivery.requestPayload, null, 2)}
                  </pre>
                </div>
                {delivery.responseBody ? (
                  <div>
                    <p className="mb-1 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                      Response body
                    </p>
                    <pre className="max-h-32 overflow-auto rounded-lg bg-muted p-2 font-mono text-[11px] leading-relaxed">
                      {delivery.responseBody}
                    </pre>
                  </div>
                ) : null}
                <p className="text-[11px] text-muted-foreground">
                  Retry re-signs the stored payload with the current secret and records a new
                  attempt in the ledger.
                </p>
              </div>
            </details>
          ))
        )}
      </div>

      {/* Ledger pagination */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <Button
            variant="outline"
            size="sm"
            className="h-7"
            disabled={page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </Button>
          <span className="tabular-nums">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="h-7"
            disabled={page >= totalPages}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}

      {/* Danger zone */}
      <div className="flex items-center justify-between rounded-xl border border-border p-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">Remove endpoint</p>
          <p className="truncate text-xs text-muted-foreground">
            Deletes the webhook and its delivery ledger (audit trail stays).
          </p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive hover:text-destructive"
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

/** Webhook registration form (TanStack Form v1 + Zod 4 + `<Field>`). */
function RegisterWebhookForm({
  isPending,
  onSubmit,
  onCancel,
}: Readonly<{
  isPending: boolean;
  onSubmit: (value: { url: string; events: string[] }) => void;
  onCancel: () => void;
}>) {
  const webhookSchema = z.object({
    url: z
      .string()
      .trim()
      .regex(/^https?:\/\/.+/, "Enter an https:// endpoint URL"),
    events: z.array(z.string()).min(1, "Subscribe to at least one event"),
  });
  const form = useForm({
    defaultValues: { url: "", events: ["listing.created"] as string[] },
    validators: { onSubmit: webhookSchema },
    onSubmit: ({ value }) => onSubmit({ url: value.url.trim(), events: value.events }),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.Field name="url">
        {(field) => (
          <Field data-invalid={!field.state.meta.isValid || undefined}>
            <FieldLabel htmlFor="webhook-url">Endpoint URL</FieldLabel>
            <FieldContent>
              <Input
                id="webhook-url"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="https://example.com/hooks/opentrove"
                inputMode="url"
                aria-invalid={!field.state.meta.isValid || undefined}
              />
              <FieldDescription>
                Deliveries are signed with `X-OpenTrove-Signature` (HMAC-SHA256).
              </FieldDescription>
              <FieldError errors={field.state.meta.errors} />
            </FieldContent>
          </Field>
        )}
      </form.Field>
      <form.Field name="events">
        {(field) => (
          <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
            <FieldLabel>Subscribed events</FieldLabel>
            <FieldContent>
              <div className="grid grid-cols-1 gap-2">
                {ALL_EVENTS.map((event) => (
                  <span key={event} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      id={`event-${event}`}
                      checked={field.state.value.includes(event)}
                      onCheckedChange={(checked) =>
                        field.handleChange(
                          checked === true
                            ? [...field.state.value, event]
                            : field.state.value.filter((item) => item !== event),
                        )
                      }
                      aria-label={event}
                    />
                    <label htmlFor={`event-${event}`} className="font-mono text-xs">
                      {event}
                    </label>
                  </span>
                ))}
              </div>
              <FieldError errors={field.state.meta.errors} />
            </FieldContent>
          </Field>
        )}
      </form.Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          Register
        </Button>
      </DialogFooter>
    </form>
  );
}
