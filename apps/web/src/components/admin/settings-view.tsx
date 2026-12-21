"use client";

import type { SupportedCurrency } from "@opentrove/client";
import { useForm } from "@tanstack/react-form";
/**
 * `/admin/settings` — Platform Governance Rules: the `platform_settings`
 * singleton editor (moderation mode, auto-approve, guards, image limits,
 * expiry, default currency) persisted through `PATCH /api/v1/admin/settings`.
 */
import { useMutation } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminMcpConnectCard } from "@/components/admin/mcp-connect-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldContent, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useAdminSettings, useInvalidateAdmin } from "@/hooks/api/admin";
import { api } from "@/lib/api-client";

/** Local editable mirror of the singleton row. */
interface SettingsDraft {
  siteName: string;
  moderationMode: "auto_approve" | "risk_gated" | "manual_review";
  autoApproveVerified: boolean;
  priceAnomalyGuard: boolean;
  escrowBeta: boolean;
  requirePhoneVerify: boolean;
  maxImagesPerListing: string;
  listingExpiryDays: string;
  defaultCurrency: SupportedCurrency;
}

const CURRENCIES = ["USD", "ETB", "EUR", "GBP"] as const;

export function SettingsView() {
  const { data, isPending } = useAdminSettings();
  const invalidate = useInvalidateAdmin();
  const [draft, setDraft] = useState<SettingsDraft | null>(null);

  useEffect(() => {
    if (data && !draft) {
      setDraft({
        siteName: data.siteName,
        moderationMode: data.moderationMode,
        autoApproveVerified: data.autoApproveVerified,
        priceAnomalyGuard: data.priceAnomalyGuard,
        escrowBeta: data.escrowBeta,
        requirePhoneVerify: data.requirePhoneVerify,
        maxImagesPerListing: String(data.maxImagesPerListing),
        listingExpiryDays: String(data.listingExpiryDays),
        defaultCurrency: (data.defaultCurrency as SupportedCurrency) ?? "USD",
      });
    }
  }, [data, draft]);

  const saveMutation = useMutation({
    mutationFn: (input: SettingsDraft) =>
      api.admin.updateSettings({
        siteName: input.siteName.trim(),
        moderationMode: input.moderationMode,
        autoApproveVerified: input.autoApproveVerified,
        priceAnomalyGuard: input.priceAnomalyGuard,
        escrowBeta: input.escrowBeta,
        requirePhoneVerify: input.requirePhoneVerify,
        maxImagesPerListing: Number(input.maxImagesPerListing),
        listingExpiryDays: Number(input.listingExpiryDays),
        defaultCurrency: input.defaultCurrency,
      }),
    onSuccess: () => {
      toast.success("Platform rules saved");
      invalidate([["admin", "settings"]]);
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Save failed"),
  });

  const governanceSchema = z.object({
    siteName: z.string().trim().min(2, "Site name is too short").max(80),
    maxImagesPerListing: z
      .string()
      .refine((value) => Number(value) >= 1 && Number(value) <= 12, "1-12 images"),
    listingExpiryDays: z
      .string()
      .refine((value) => Number(value) >= 7 && Number(value) <= 365, "7-365 days"),
  });
  const governanceForm = useForm({
    defaultValues: {
      siteName: draft?.siteName ?? "",
      maxImagesPerListing: draft?.maxImagesPerListing ?? "8",
      listingExpiryDays: draft?.listingExpiryDays ?? "30",
    },
    validators: { onSubmit: governanceSchema },
    onSubmit: ({ value }) => {
      if (!draft) return;
      const next: SettingsDraft = { ...draft, ...value };
      setDraft(next);
      saveMutation.mutate(next);
    },
  });

  if (isPending || !draft) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  const toggles: Array<{ key: keyof SettingsDraft; label: string; hint: string }> = [
    {
      key: "autoApproveVerified",
      label: "Auto-approve verified sellers",
      hint: "KYC-verified sellers skip the moderation queue.",
    },
    {
      key: "priceAnomalyGuard",
      label: "Price anomaly guard",
      hint: "Flags listings priced far below the category median.",
    },
    {
      key: "escrowBeta",
      label: "SafePay escrow beta",
      hint: "Escrow-style transactions for eligible listings.",
    },
    {
      key: "requirePhoneVerify",
      label: "Require phone verification",
      hint: "New sellers must verify a phone number before posting.",
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Platform Rules"
        description="Governance switches for the whole marketplace — moderation pipeline behavior, trust guards, and listing limits."
        actions={
          <Button
            size="sm"
            disabled={saveMutation.isPending}
            onClick={() => void governanceForm.handleSubmit()}
          >
            <Save aria-hidden="true" className="size-4" />
            {saveMutation.isPending ? "Saving…" : "Save Rules"}
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Identity & listing limits</CardTitle>
          <CardDescription>Core platform identity and per-listing constraints.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <governanceForm.Field name="siteName">
            {(field) => (
              <Field data-invalid={!field.state.meta.isValid || undefined}>
                <FieldLabel htmlFor="settings-site-name">Site name</FieldLabel>
                <FieldContent>
                  <Input
                    id="settings-site-name"
                    name={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    maxLength={80}
                    aria-invalid={!field.state.meta.isValid || undefined}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </FieldContent>
              </Field>
            )}
          </governanceForm.Field>
          <governanceForm.Field name="maxImagesPerListing">
            {(field) => (
              <Field data-invalid={!field.state.meta.isValid || undefined}>
                <FieldLabel htmlFor="settings-max-images">Max images per listing</FieldLabel>
                <FieldContent>
                  <Input
                    id="settings-max-images"
                    name={field.name}
                    type="number"
                    min={1}
                    max={12}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    aria-invalid={!field.state.meta.isValid || undefined}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </FieldContent>
              </Field>
            )}
          </governanceForm.Field>
          <governanceForm.Field name="listingExpiryDays">
            {(field) => (
              <Field data-invalid={!field.state.meta.isValid || undefined}>
                <FieldLabel htmlFor="settings-expiry">Listing expiry (days)</FieldLabel>
                <FieldContent>
                  <Input
                    id="settings-expiry"
                    name={field.name}
                    type="number"
                    min={7}
                    max={365}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    aria-invalid={!field.state.meta.isValid || undefined}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </FieldContent>
              </Field>
            )}
          </governanceForm.Field>
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Moderation pipeline</CardTitle>
          <CardDescription>
            How new listings flow through the trust engine before going live.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="settings-moderation-mode">Moderation mode</Label>
              <Select
                value={draft.moderationMode}
                onValueChange={(value) =>
                  setDraft({ ...draft, moderationMode: value as SettingsDraft["moderationMode"] })
                }
              >
                <SelectTrigger id="settings-moderation-mode" className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto_approve">Auto-approve everything</SelectItem>
                  <SelectItem value="risk_gated">Risk-gated (default)</SelectItem>
                  <SelectItem value="manual_review">Manual review</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="settings-currency">Default currency</Label>
              <Select
                value={draft.defaultCurrency}
                onValueChange={(value) =>
                  setDraft({ ...draft, defaultCurrency: value as SupportedCurrency })
                }
              >
                <SelectTrigger id="settings-currency" className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Separator />

          <ul className="space-y-3">
            {toggles.map((toggle) => (
              <li
                key={String(toggle.key)}
                className="flex items-center justify-between rounded-xl border border-border p-3"
              >
                <div>
                  <p className="text-sm font-medium">{toggle.label}</p>
                  <p className="text-xs text-muted-foreground">{toggle.hint}</p>
                </div>
                <Switch
                  checked={Boolean(draft[toggle.key])}
                  onCheckedChange={(checked) => setDraft({ ...draft, [toggle.key]: checked })}
                  aria-label={toggle.label}
                />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* Wire an AI agent into the ops plane */}
      <AdminMcpConnectCard />
    </div>
  );
}
