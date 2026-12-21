"use client";

/**
 * `/admin/webhooks` — API & Webhooks: register endpoints (URL + the six
 * lifecycle event checkboxes), toggle active, delete, and **Ping** with
 * real HTTP status + response timing toasts. Every registration shows its
 * HMAC signing secret for subscriber verification.
 */
import type { WebhookEventName, WebhookRecord } from "@opentrove/client";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { Activity, Copy, Plus, Radio, Trash2, Webhook as WebhookIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useAdminWebhooks, useInvalidateAdmin } from "@/hooks/api/admin";
import { api } from "@/lib/api-client";
import { timeAgo } from "@/lib/format";
import { useAdminTableState, webhooksTableParsers } from "@/lib/table-url-state";

const ALL_EVENTS: WebhookEventName[] = [
  "listing.created",
  "listing.flagged",
  "listing.moderated",
  "boost.paid",
  "report.created",
  "kyc.verified",
];

export function WebhooksView() {
  const { data: webhooks, isPending } = useAdminWebhooks();
  const invalidate = useInvalidateAdmin();
  const [createOpen, setCreateOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<WebhookEventName[]>(["listing.created"]);
  // URL-persisted quick filters over the fetched endpoint list.
  const [filterState, patchFilter] = useAdminTableState(webhooksTableParsers);
  const { active, event } = filterState;
  const visibleWebhooks = (webhooks ?? []).filter((webhook) => {
    if (active !== null && webhook.isActive !== active) return false;
    if (event && !webhook.events.includes(event as WebhookEventName)) return false;
    return true;
  });

  const createMutation = useMutation({
    mutationFn: (payload: { url: string; events: WebhookEventName[] }) =>
      api.admin.createWebhook({ url: payload.url.trim(), events: payload.events, isActive: true }),
    onSuccess: (record) => {
      toast.success(`Webhook ${record.publicId} registered`);
      setCreateOpen(false);
      setUrl("");
      setEvents(["listing.created"]);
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
      toast.success(`Webhook ${result.id} deleted`);
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Delete failed"),
  });

  const pingMutation = useMutation({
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

  return (
    <div>
      <AdminPageHeader
        title="API & Webhooks"
        description="Register HMAC-SHA256 signed webhook endpoints for the six platform lifecycle events and verify them with live pings."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden="true" className="size-4" />
            Register Webhook
          </Button>
        }
      />

      {isPending ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed-count skeleton placeholders
            <Skeleton key={index} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : (webhooks ?? []).length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center">
          <WebhookIcon aria-hidden="true" className="mx-auto size-10 text-muted-foreground/50" />
          <p className="mt-3 font-display font-semibold">No webhooks registered</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Register an endpoint to receive signed listing, report, boost, and KYC events.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={active === true ? "default" : "outline"}
              size="sm"
              className="h-8"
              aria-pressed={active === true}
              onClick={() => void patchFilter({ active: active === true ? null : true })}
            >
              Active only
            </Button>
            <Select
              value={event ?? "any"}
              onValueChange={(value) => void patchFilter({ event: value === "any" ? null : value })}
            >
              <SelectTrigger size="sm" className="h-8 w-44" aria-label="Filter by subscribed event">
                <SelectValue placeholder="All events" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">All events</SelectItem>
                {ALL_EVENTS.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {active !== null || event !== null ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-8"
                onClick={() => void patchFilter({ active: null, event: null })}
              >
                Clear
              </Button>
            ) : null}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {visibleWebhooks.map((webhook) => (
              <Card key={webhook.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-mono text-sm">
                      <Radio aria-hidden="true" className="size-4 text-indigo-500" />
                      {webhook.publicId}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Activity aria-hidden="true" className="size-3.5" />
                        {webhook.deliveriesCount} sent
                      </span>
                      <Switch
                        checked={webhook.isActive}
                        onCheckedChange={() => toggleMutation.mutate(webhook)}
                        aria-label={`Toggle ${webhook.publicId}`}
                      />
                    </span>
                  </CardTitle>
                  <CardDescription className="truncate font-mono text-xs">
                    {webhook.url}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {webhook.events.map((event) => (
                      <Badge key={event} variant="secondary" className="font-mono text-[10px]">
                        {event}
                      </Badge>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      Last delivered{" "}
                      {webhook.lastDeliveredAt ? timeAgo(webhook.lastDeliveredAt) : "never"}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      aria-label={`Copy signing secret for ${webhook.publicId}`}
                      onClick={() => {
                        void navigator.clipboard
                          .writeText(webhook.secret)
                          .then(() => toast.success("Signing secret copied"))
                          .catch(() => toast.error("Clipboard unavailable"));
                      }}
                    >
                      <Copy aria-hidden="true" className="size-3.5" />
                      Secret
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      disabled={pingMutation.isPending}
                      onClick={() => pingMutation.mutate(webhook)}
                    >
                      Ping
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-destructive hover:text-destructive"
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(webhook)}
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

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
