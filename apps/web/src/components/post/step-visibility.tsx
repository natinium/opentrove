"use client";

import type {
  CategoryItem,
  CreateListingResult,
  LocationItem,
  SupportedCurrency,
} from "@opentrove/client";
import { AlertTriangle, CheckCircle2, Flame, Gem, Loader2, Rocket } from "lucide-react";
/**
 * Wizard step 3 — visibility tier + review summary + publish. The publish
 * result surfaces immediately: approved listings go live, flagged or
 * pending items explain the trust-engine decision.
 */
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { conditionLabel, formatPrice, type RateTable } from "@/lib/format";
import { priceToCents } from "@/lib/post-wizard-validation";
import { cn } from "@/lib/utils";
import { type DraftTier, useDraftListingStore } from "@/stores/draft-listing-store";

const TIERS = [
  {
    value: "standard" as const,
    label: "Standard",
    price: "Free",
    description: "Regular feed placement.",
  },
  {
    value: "featured" as const,
    label: "Featured — 7d",
    price: "$9",
    description: "Amber badge, boosted in the feed.",
  },
  {
    value: "spotlight" as const,
    label: "Spotlight Hero",
    price: "$24",
    description: "Hero placement, maximum reach.",
  },
];

export function StepVisibility({
  categories,
  locations,
  currency,
  rates,
  publishing,
  publishError,
  publishResult,
  onPublish,
}: Readonly<{
  categories: CategoryItem[];
  locations: LocationItem[];
  currency: SupportedCurrency;
  rates: RateTable;
  publishing: boolean;
  publishError: string | null;
  publishResult: CreateListingResult | null;
  onPublish: (tier: DraftTier) => void;
}>) {
  const draft = useDraftListingStore();
  const category = categories.find((entry) => entry.id === draft.categoryId);
  const location = locations.find((entry) => entry.id === draft.locationId);
  const usdCents = priceToCents(draft.price);

  if (publishResult) {
    const listing = publishResult.listing;
    const approved = listing.status === "approved";
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-border/70 p-8 text-center">
        {approved ? (
          <CheckCircle2 aria-hidden="true" className="size-10 text-emerald-500" />
        ) : (
          <AlertTriangle aria-hidden="true" className="size-10 text-amber-500" />
        )}
        <h3 className="font-display text-lg font-semibold">
          {approved
            ? `${listing.publicId} is live`
            : `${listing.publicId} is in ${listing.status} review`}
        </h3>
        <p className="max-w-md text-sm text-muted-foreground">
          {approved
            ? "Your listing is on the marketplace feed right now."
            : "The trust engine flagged this submission for moderation. A moderator will review it shortly."}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/listings/${listing.publicId}`}>View listing</Link>
          </Button>
          <Button asChild size="sm" className="royal-gradient border-0 text-primary-foreground">
            <Link href="/profile">Go to My Listings</Link>
          </Button>
        </div>
        {publishResult.hooksRun.length > 0 ? (
          <p className="font-mono text-[10px] text-muted-foreground">
            pipeline: {publishResult.hooksRun.join(" → ")}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5" data-testid="post-step-visibility">
      <div className="grid gap-3 sm:grid-cols-3">
        {TIERS.map((tier) => {
          const active = draft.tier === tier.value;
          return (
            <button
              key={tier.value}
              type="button"
              aria-pressed={active}
              onClick={() => draft.setField("tier", tier.value)}
              className={cn(
                "flex flex-col gap-1 rounded-xl border p-4 text-left transition-colors",
                active
                  ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                  : "border-border/70 hover:border-primary/40",
              )}
            >
              <span className="flex items-center gap-1.5 font-display text-sm font-semibold">
                {tier.value === "spotlight" ? (
                  <Gem aria-hidden="true" className="size-3.5 text-amber-500" />
                ) : tier.value === "featured" ? (
                  <Flame aria-hidden="true" className="size-3.5 text-amber-500" />
                ) : (
                  <Rocket aria-hidden="true" className="size-3.5 text-muted-foreground" />
                )}
                {tier.label}
              </span>
              <span className="font-display text-lg font-bold text-primary">{tier.price}</span>
              <span className="text-xs text-muted-foreground">{tier.description}</span>
            </button>
          );
        })}
      </div>

      {/* Review summary */}
      <Card>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <ReviewRow label="Headline" value={draft.title || "—"} wide />
          <ReviewRow label="Category" value={category?.name ?? "—"} />
          <ReviewRow label="Condition" value={conditionLabel(draft.condition)} />
          <ReviewRow
            label="Price"
            value={
              usdCents !== null
                ? `${formatPrice(usdCents, "USD", rates)} (≈ ${formatPrice(usdCents, currency, rates)})`
                : "Contact for Price"
            }
          />
          <ReviewRow label="Negotiable" value={draft.negotiable ? "Yes (OBO)" : "Fixed"} />
          <ReviewRow label="Location" value={location?.name ?? "—"} />
          <ReviewRow label="Photos" value={`${draft.images.length}/6`} />
          <ReviewRow label="Description" value={`${draft.description.length} characters`} />
          {Object.keys(draft.attributes).length > 0 ? (
            <ReviewRow
              label="Attributes"
              value={Object.entries(draft.attributes)
                .map(([key, value]) => `${key.replace(/_/g, " ")}: ${String(value)}`)
                .join(" · ")}
              wide
            />
          ) : null}
        </CardContent>
      </Card>

      {publishError ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {publishError}
        </p>
      ) : null}

      <div className="ml-auto flex gap-2">
        <Button variant="outline" onClick={() => draft.setStep(2)}>
          Back
        </Button>
        <Button
          onClick={() => onPublish(draft.tier)}
          disabled={publishing}
          className="royal-gradient border-0 text-primary-foreground"
        >
          {publishing ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <Rocket aria-hidden="true" className="size-4" />
          )}
          {publishing ? "Publishing…" : "Publish"}
        </Button>
      </div>
    </div>
  );
}

function ReviewRow({
  label,
  value,
  wide = false,
}: Readonly<{ label: string; value: string; wide?: boolean }>) {
  return (
    <div className={cn("rounded-lg bg-muted/40 px-3 py-2", wide && "sm:col-span-2")}>
      <p className="text-[10px] tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="line-clamp-2 text-sm font-medium">{value}</p>
    </div>
  );
}
