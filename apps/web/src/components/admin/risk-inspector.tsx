"use client";

import type { ListingSimilarityReport, SimilarListingMatch } from "@opentrove/client";
import { useForm } from "@tanstack/react-form";
/**
 * Sticky side-by-side Risk Inspector for the moderation queue: full
 * listing content (image, price, description, dynamic specs), the seller
 * trust card, the trust-engine score with reasons, the duplicate-title
 * similarity warning (linked to the matching listing), the live
 * duplicate-cluster report (9C-4: pg_trgm matches, price vs category
 * median, seller audit counts, one-click Mark Duplicate), and every action
 * (approve / reject-with-reason / spotlight / delete) — all audited and
 * webhook-fanned server-side.
 */
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eye,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  UserX,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useAssignmentTimeline, useDecideModeration, useModerationAssign } from "@/hooks/api/admin";
import { useCurrencyRates } from "@/hooks/api/catalog";
import { usePreferences } from "@/hooks/use-preferences";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api-client";
import { formatPrice, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Preset rejection reasons surfaced in the inspector. */
export const REJECT_PRESETS = [
  "Suspected Off-Platform Scam",
  "Duplicate Listing",
  "Prohibited Item",
  "Misleading Price",
] as const;

/** Parses `duplicate_title:42% similar to AD-4821` reasons into the match. */
export function parseSimilarityMatch(
  reasons: string[],
): { publicId: string; similarity: number } | null {
  for (const reason of reasons) {
    const match = /^duplicate_title:(\d+)% similar to (AD-[0-9]+)$/.exec(reason);
    if (match && match[1] !== undefined && match[2] !== undefined) {
      return { publicId: match[2], similarity: Number(match[1]) };
    }
  }
  return null;
}

/** Risk band color helper shared by the table and inspector. */
export function riskBadgeClass(score: number): string {
  if (score >= 60) return "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400";
  if (score >= 40) return "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400";
  return "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
}

export function RiskInspector({
  publicId,
  riskScore,
  riskReasons,
  insights,
  insightsPending,
  onMarkDuplicate,
  assigneeHandle,
  assignedToUserId,
  onClose,
}: Readonly<{
  publicId: string;
  riskScore: number;
  riskReasons: string[];
  /** Live 9C-4 report: duplicate cluster + category median price context. */
  insights?: ListingSimilarityReport | null;
  insightsPending?: boolean;
  /** Prefills the queue's mark-duplicate dialog with a canonical AD-####. */
  onMarkDuplicate?: (canonicalId: string) => void;
  /** 9C-5 assignment state for the current row. */
  assigneeHandle?: string | null;
  assignedToUserId?: string | null;
  onClose: () => void;
}>) {
  const { currency } = usePreferences();
  const { data: ratesData } = useCurrencyRates();
  const rates = ratesData?.rates;
  const [rejectOpen, setRejectOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const { user: me } = useSession();

  const decide = useDecideModeration();
  const assign = useModerationAssign();
  const timeline = useAssignmentTimeline(publicId);

  const detailQuery = useQuery({
    queryKey: ["admin", "listing-detail", publicId],
    queryFn: () => api.listings.get(publicId),
  });
  const detail = detailQuery.data;
  const similarity = parseSimilarityMatch(riskReasons);

  const runAction = (action: "approve" | "feature" | "unfeature" | "delete", note?: string) => {
    decide.mutate(
      { id: publicId, body: { action, note } },
      {
        onSuccess: (result) => {
          toast.success(`${publicId}: ${result.action} applied`);
          if (action === "delete") onClose();
        },
        onError: (error: unknown) =>
          toast.error(error instanceof Error ? error.message : "Action failed"),
      },
    );
  };

  return (
    <Card className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Eye aria-hidden="true" className="size-4" />
            Risk Inspector
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="Close inspector"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </CardTitle>
        <CardDescription className="font-mono">{publicId}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {detailQuery.isPending ? (
          <>
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-16 w-full" />
          </>
        ) : !detail ? (
          <p className="text-sm text-destructive">Could not load listing detail</p>
        ) : (
          <>
            {/* Primary image */}
            {detail.images.length > 0 ? (
              // biome-ignore lint/performance/noImgElement: moderator image preview varies in size; plain img keeps the panel fluid
              <img
                src={detail.images[0]?.url}
                alt={detail.images[0]?.altText ?? detail.title}
                className="h-40 w-full rounded-xl border border-border object-cover"
              />
            ) : (
              <div className="flex h-40 w-full items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
                No image attached
              </div>
            )}

            <div>
              <h3 className="font-display leading-tight font-bold">{detail.title}</h3>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                <span>{formatPrice(detail.priceCents, currency, rates)}</span>
                {detail.isNegotiable ? <span>· OBO</span> : null}
                <span>· {detail.category.name}</span>
                {insights?.priceContext ? (
                  <PriceVsMedianBadge priceContext={insights.priceContext} />
                ) : null}
              </div>
            </div>

            {/* Seller trust card */}
            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{detail.seller.name}</p>
                <p className="text-xs text-muted-foreground">
                  @{detail.seller.handle} · {detail.seller.locationCity ?? "—"}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                {detail.seller.kycStatus === "verified" ? (
                  <Badge className="border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    KYC Verified
                  </Badge>
                ) : (
                  <Badge variant="outline">Unverified</Badge>
                )}
                <span className="text-xs text-muted-foreground">
                  Trust {detail.seller.trustScore}
                </span>
              </div>
            </div>

            {/* Risk block */}
            <div className="rounded-xl border border-border p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Trust Engine Score
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-sm font-bold tabular-nums",
                    riskBadgeClass(riskScore),
                  )}
                >
                  {riskScore}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full",
                    riskScore >= 60
                      ? "bg-rose-500"
                      : riskScore >= 40
                        ? "bg-amber-500"
                        : "bg-emerald-500",
                  )}
                  style={{ width: `${riskScore}%` }}
                />
              </div>
              {riskReasons.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {riskReasons.map((reason) => (
                    <li key={reason}>
                      <Badge variant="secondary" className="font-mono text-[10px]">
                        {reason}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">No risk reasons recorded</p>
              )}
              {similarity ? (
                <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
                  <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                  <span>
                    Duplicate suspicion: {similarity.similarity}% title match with{" "}
                    <Link
                      href={`/listings/${similarity.publicId}`}
                      className="font-mono underline underline-offset-2"
                      target="_blank"
                    >
                      {similarity.publicId}
                    </Link>
                  </span>
                </div>
              ) : null}
            </div>

            {/* Description */}
            <div>
              <p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Description
              </p>
              <p className="max-h-32 overflow-y-auto text-sm leading-relaxed whitespace-pre-wrap">
                {detail.description || "—"}
              </p>
            </div>

            {/* Duplicate cluster (9C-4) */}
            <DuplicateClusterSection
              insights={insights}
              pending={Boolean(insightsPending)}
              onMarkDuplicate={onMarkDuplicate}
            />

            {/* Dynamic specs */}
            {Object.keys(detail.attributes).length > 0 ? (
              <div>
                <p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Specs
                </p>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
                  {Object.entries(detail.attributes).map(([key, value]) => (
                    <div key={key} className="flex flex-col">
                      <dt className="text-xs capitalize text-muted-foreground">
                        {key.replaceAll("_", " ")}
                      </dt>
                      <dd className="font-medium">{String(value)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}

            <p className="text-xs text-muted-foreground">
              Listed {timeAgo(detail.createdAt)} · {detail.viewsCount} views
            </p>
          </>
        )}

        <Separator />

        {/* Assignment (9C-5) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Assignment
            </p>
            {assigneeHandle ? (
              <Badge variant="outline" className="text-[10px]">
                @{assigneeHandle}
              </Badge>
            ) : (
              <span className="text-xs text-muted-foreground">Unassigned</span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {me && assignedToUserId === me.id ? (
              <Button
                size="sm"
                variant="outline"
                disabled={assign.isPending}
                aria-label="Unassign this listing"
                onClick={() =>
                  assign.mutate(
                    { id: publicId, assigneeId: null },
                    {
                      onSuccess: () => toast.success(`${publicId} unassigned`),
                      onError: (error: unknown) =>
                        toast.error(error instanceof Error ? error.message : "Unassign failed"),
                    },
                  )
                }
              >
                <UserX aria-hidden="true" className="size-4" />
                Unassign
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={assign.isPending || !me}
                aria-label="Assign this listing to me"
                onClick={() =>
                  me &&
                  assign.mutate(
                    { id: publicId, assigneeId: me.id },
                    {
                      onSuccess: () => toast.success(`${publicId} assigned to me`),
                      onError: (error: unknown) =>
                        toast.error(error instanceof Error ? error.message : "Assign failed"),
                    },
                  )
                }
              >
                <UserPlus aria-hidden="true" className="size-4" />
                Assign to me
              </Button>
            )}
            <Button asChild variant="ghost" size="sm">
              <Link href={`/listings/${publicId}`} target="_blank">
                <Copy aria-hidden="true" className="size-4" />
                Open public listing
              </Link>
            </Button>
          </div>
        </div>

        {/* Assignment timeline (9C-5) */}
        <AssignmentTimeline items={timeline.data ?? []} pending={timeline.isPending} />

        <Separator />

        {/* Actions */}
        <div className="space-y-2">
          {rejectOpen ? (
            <RejectReasonPanel
              isPending={decide.isPending}
              onConfirm={(reason) =>
                decide.mutate(
                  { id: publicId, body: { action: "reject", note: reason } },
                  {
                    onSuccess: () => {
                      toast.success(`${publicId} rejected`);
                      setRejectOpen(false);
                    },
                    onError: (error: unknown) =>
                      toast.error(error instanceof Error ? error.message : "Reject failed"),
                  },
                )
              }
              onCancel={() => {
                setRejectOpen(false);
              }}
            />
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button
                size="sm"
                disabled={decide.isPending}
                onClick={() => runAction("approve")}
                className="col-span-2"
              >
                <CheckCircle2 aria-hidden="true" className="size-4" />
                Approve Live
              </Button>
              <Button size="sm" variant="destructive" onClick={() => setRejectOpen(true)}>
                <ShieldAlert aria-hidden="true" className="size-4" />
                Reject…
              </Button>
              {detail?.featured ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={decide.isPending}
                  onClick={() => runAction("unfeature")}
                >
                  <Star aria-hidden="true" className="size-4" />
                  Remove Spotlight
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={decide.isPending}
                  onClick={() => runAction("feature", undefined)}
                >
                  <Sparkles aria-hidden="true" className="size-4" />
                  Grant Spotlight
                </Button>
              )}
              {confirmingDelete ? (
                <Button
                  size="sm"
                  variant="destructive"
                  className="col-span-2"
                  disabled={decide.isPending}
                  onClick={() => runAction("delete")}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  Confirm Delete Permanently
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  className="col-span-2 text-destructive hover:text-destructive"
                  onClick={() => setConfirmingDelete(true)}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  Delete Listing
                </Button>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** Inline rejection reason form (TanStack Form v1 + Zod 4 + `<Field>`). */
function RejectReasonPanel({
  isPending,
  onConfirm,
  onCancel,
}: Readonly<{
  isPending: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}>) {
  const rejectSchema = z.object({
    reason: z.string().trim().min(4, "Give a rejection reason (min 4 chars)").max(500),
  });
  const form = useForm({
    defaultValues: { reason: String(REJECT_PRESETS[0] ?? "") },
    validators: { onSubmit: rejectSchema },
    onSubmit: ({ value }) => onConfirm(value.reason.trim()),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="space-y-2 rounded-xl border border-border p-3"
    >
      <div className="flex flex-wrap gap-1.5">
        {REJECT_PRESETS.map((preset) => (
          <Button
            key={preset}
            type="button"
            size="sm"
            variant={form.state.values.reason === preset ? "default" : "outline"}
            className="h-7 text-xs"
            onClick={() => form.setFieldValue("reason", preset)}
          >
            {preset}
          </Button>
        ))}
      </div>
      <form.Field name="reason">
        {(field) => (
          <Field data-invalid={!field.state.meta.isValid || undefined}>
            <FieldLabel htmlFor="reject-reason">
              Rejection reason (the seller sees this on their profile)
            </FieldLabel>
            <FieldContent>
              <Input
                id="reject-reason"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="Or type a custom reason…"
                maxLength={500}
                aria-invalid={!field.state.meta.isValid || undefined}
              />
              <FieldDescription>
                Seller-facing note stored on the moderation decision.
              </FieldDescription>
              <FieldError errors={field.state.meta.errors} />
            </FieldContent>
          </Field>
        )}
      </form.Field>
      <div className="flex gap-2">
        <Button size="sm" variant="destructive" disabled={isPending} type="submit">
          <ShieldAlert aria-hidden="true" className="size-4" />
          Confirm Reject
        </Button>
        <Button size="sm" variant="ghost" type="button" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Price-vs-category-median badge (9C-4): above/below/at with the delta %. */
export function PriceVsMedianBadge({
  priceContext,
}: Readonly<{ priceContext: NonNullable<ListingSimilarityReport["priceContext"]> }>) {
  const { deltaPct, direction, categoryMedianCents } = priceContext;
  const absDelta = Math.abs(deltaPct);
  const label = direction === "at" ? "at median" : `${absDelta}% ${direction} median`;
  const tone =
    absDelta >= 50
      ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400"
      : absDelta >= 20
        ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
        : "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
  return (
    <Badge
      variant="outline"
      className={cn("h-5 px-1.5 text-[10px] tabular-nums", tone)}
      title={`Category median: ${categoryMedianCents} cents`}
    >
      {label}
    </Badge>
  );
}

/** Live duplicate-cluster report (9C-4): pg_trgm matches + 1-click action. */
function DuplicateClusterSection({
  insights,
  pending,
  onMarkDuplicate,
}: Readonly<{
  insights: ListingSimilarityReport | null | undefined;
  pending: boolean;
  onMarkDuplicate?: (canonicalId: string) => void;
}>) {
  if (pending) {
    return (
      <div className="space-y-1.5">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Duplicate cluster
        </p>
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }
  if (!insights || insights.matches.length === 0) {
    return (
      <div>
        <p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Duplicate cluster
        </p>
        <p className="rounded-lg border border-dashed border-border p-2 text-xs text-muted-foreground">
          No similar titles above the {Math.round((insights?.threshold ?? 0.55) * 100)}% trigram
          bar.
        </p>
      </div>
    );
  }
  return (
    <div data-testid="duplicate-cluster">
      <div className="mb-1 flex items-center justify-between">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Duplicate cluster
        </p>
        <Badge variant="outline" className="h-5 px-1.5 text-[10px] tabular-nums">
          {insights.clusterSize} match{insights.clusterSize === 1 ? "" : "es"}
        </Badge>
      </div>
      <ul className="space-y-1.5">
        {insights.matches.map((match) => (
          <DuplicateClusterRow key={match.id} match={match} onMarkDuplicate={onMarkDuplicate} />
        ))}
      </ul>
    </div>
  );
}

function DuplicateClusterRow({
  match,
  onMarkDuplicate,
}: Readonly<{
  match: SimilarListingMatch;
  onMarkDuplicate?: (canonicalId: string) => void;
}>) {
  const tone =
    match.sameSeller || match.similarity >= 85
      ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400"
      : "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400";
  return (
    <li className="flex items-center justify-between gap-2 rounded-lg border border-border p-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant="outline"
            className={cn("h-5 px-1.5 text-[10px] font-bold tabular-nums", tone)}
          >
            {match.similarity}%
          </Badge>
          <span className="truncate text-sm" title={match.title}>
            {match.title}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          <span className="font-mono">{match.publicId}</span> · {match.status}
          {match.sameSeller ? " · same seller" : ""}
          {match.sellerHandle ? ` · @${match.sellerHandle}` : ""}
          {match.sellerAuditCount > 0 ? ` · ${match.sellerAuditCount} audit events` : ""}
        </p>
      </div>
      {onMarkDuplicate ? (
        <Button
          size="sm"
          variant="outline"
          className="h-7 shrink-0"
          aria-label={`Mark this listing as duplicate of ${match.publicId}`}
          onClick={() => onMarkDuplicate(match.publicId)}
        >
          <Copy aria-hidden="true" className="size-3.5" />
          Mark dup
        </Button>
      ) : null}
    </li>
  );
}

/** Moderation-stream assignment audit trail (9C-5). */
function AssignmentTimeline({
  items,
  pending,
}: Readonly<{
  items: Array<{
    id: string;
    action: string;
    summary: string;
    actorLabel: string;
    createdAt: string;
  }>;
  pending: boolean;
}>) {
  if (pending) {
    return <Skeleton className="h-12 w-full" />;
  }
  return (
    <div>
      <p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        Assignment history
      </p>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-2 text-xs text-muted-foreground">
          No assignment events yet.
        </p>
      ) : (
        <ol className="space-y-1.5">
          {items.map((event) => (
            <li
              key={event.id}
              className="flex items-start gap-2 rounded-lg border border-border p-2 text-xs"
            >
              {event.action === "moderation.assigned" ? (
                <UserPlus
                  aria-hidden="true"
                  className="mt-0.5 size-3.5 shrink-0 text-emerald-500"
                />
              ) : (
                <UserX
                  aria-hidden="true"
                  className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                />
              )}
              <div className="min-w-0">
                <p className="truncate">{event.summary}</p>
                <p className="text-[10px] text-muted-foreground">
                  {event.actorLabel} · {timeAgo(event.createdAt)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
