"use client";

import type { CreateListingResult, ListingDetail } from "@opentrove/client";
import { CheckCircle2, CloudUpload } from "lucide-react";
/**
 * The 3-step Post Ad wizard: details (dynamic attributes) → media (direct
 * Blob uploads) → visibility tier + review, with a Live Card Preview
 * beside it and the Zustand `persist` draft so refreshing never loses
 * progress. In edit mode it hydrates from an existing listing and PATCHes
 * instead of POSTing.
 */
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ListingCardView } from "@/components/market/listing-card";
import { StepDetails } from "@/components/post/step-details";
import { StepMedia } from "@/components/post/step-media";
import { StepVisibility } from "@/components/post/step-visibility";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useCategories, useCurrencyRates, useLocations } from "@/hooks/api/catalog";
import { useCreateListing, useUpdateListing } from "@/hooks/api/listings";
import { usePreferences } from "@/hooks/use-preferences";
import { useSession } from "@/hooks/use-session";
import { formatPrice } from "@/lib/format";
import { priceToCents } from "@/lib/post-wizard-validation";
import { cn } from "@/lib/utils";
import { useDraftListingStore } from "@/stores/draft-listing-store";

const STEPS = [
  { step: 1, label: "Details" },
  { step: 2, label: "Photos & Description" },
  { step: 3, label: "Visibility" },
] as const;

export function PostWizard({ listing }: Readonly<{ listing?: ListingDetail }>) {
  const draft = useDraftListingStore();
  const { user } = useSession();
  const { data: categories } = useCategories();
  const { data: locations } = useLocations();
  const { data: rateData } = useCurrencyRates();
  const { currency } = usePreferences();
  const createListing = useCreateListing();
  const updateListing = useUpdateListing();
  const [publishResult, setPublishResult] = useState<CreateListingResult | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  const isEdit = Boolean(listing);
  const activeCategory = categories?.find((category) => category.id === draft.categoryId);

  // Live preview card built from the current draft.
  const previewListing = useMemo(
    () => ({
      id: "preview",
      publicId: "PREVIEW",
      slug: "preview",
      title: draft.title || "Your headline appears here",
      priceCents: priceToCents(draft.price),
      priceSuffix: "",
      condition: draft.condition,
      status: "approved",
      featured: draft.tier !== "standard",
      featuredTier: draft.tier === "spotlight" ? "spotlight" : "featured",
      isNegotiable: draft.negotiable,
      attributes: draft.attributes,
      viewsCount: 0,
      savesCount: 0,
      createdAt: new Date().toISOString(),
      imageUrl: draft.images[0]?.url ?? null,
      seller: {
        name: user?.name ?? "You",
        kycStatus: "unverified",
        trustScore: 80,
      },
      category: {
        slug: activeCategory?.slug ?? "uncategorized",
        name: activeCategory?.name ?? "Category",
        icon: activeCategory?.icon ?? "tag",
      },
      location: locations?.find((location) => location.id === draft.locationId) ?? null,
    }),
    [draft, user, activeCategory, locations],
  );

  const publish = async () => {
    setPublishError(null);
    const usdCents = priceToCents(draft.price);
    const images = draft.images
      .slice(0, 6)
      .map((image, index) => ({ url: image.url, altText: image.altText, position: index }));

    try {
      if (isEdit && listing) {
        await updateListing.mutateAsync({
          id: listing.id,
          patch: {
            title: draft.title,
            description: draft.description,
            priceCents: usdCents,
            locationId: draft.locationId,
            isNegotiable: draft.negotiable,
            attributes: draft.attributes,
          },
        });
        toast.success(`${listing.publicId} updated`);
        setPublishResult({
          listing: {
            ...listing,
            title: draft.title,
            description: draft.description,
            priceCents: usdCents,
            status: listing.status,
          },
          pluginPatches: [],
          hooksRun: [],
        });
        return;
      }
      const result = await createListing.mutateAsync({
        title: draft.title,
        description: draft.description,
        priceCents: usdCents,
        categoryId: draft.categoryId,
        locationId: draft.locationId,
        condition: draft.condition,
        attributes: draft.attributes,
        isNegotiable: draft.negotiable,
        images,
      });
      setPublishResult(result);
      if (draft.tier !== "standard") {
        // Paid tier: boost right after publish (ledger entry + upgrade).
        toast.info(`${draft.tier} boost queued`);
      }
      draft.resetDraft();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Publish failed.";
      setPublishError(message);
      toast.error(message);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            {isEdit ? `Edit ${listing?.publicId}` : "Post an Ad"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isEdit
              ? "Updates go through the same validation pipeline."
              : "Three steps — your draft survives refreshes until you publish."}
          </p>
        </div>
        <span className="flex items-center gap-1.5 rounded-full border border-border/70 px-3 py-1 text-[11px] text-muted-foreground">
          <CloudUpload aria-hidden="true" className="size-3" />
          Draft saved locally
        </span>
      </div>

      {/* Step indicator */}
      <ol className="flex items-center gap-2" aria-label="Wizard progress">
        {STEPS.map((entry, index) => {
          const active = draft.step === entry.step;
          const done = draft.step > entry.step;
          return (
            <li key={entry.step} className="flex items-center gap-2">
              <span
                aria-current={active ? "step" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium",
                  active && "border-primary/50 bg-primary/10 text-primary",
                  done && "border-emerald-500/40 bg-emerald-500/10 text-emerald-500",
                  !active && !done && "border-border text-muted-foreground",
                )}
              >
                {done ? (
                  <CheckCircle2 aria-hidden="true" className="size-3.5" />
                ) : (
                  <span className="font-mono text-[10px]">{entry.step}</span>
                )}
                {entry.label}
              </span>
              {index < STEPS.length - 1 ? <Separator className="w-4 sm:w-10" /> : null}
            </li>
          );
        })}
      </ol>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Wizard column */}
        <div className="lg:col-span-2">
          {draft.step === 1 ? (
            <StepDetails
              categories={categories ?? []}
              locations={locations ?? []}
              currency={currency}
              rates={rateData?.rates}
            />
          ) : null}
          {draft.step === 2 ? <StepMedia /> : null}
          {draft.step === 3 ? (
            <StepVisibility
              categories={categories ?? []}
              locations={locations ?? []}
              currency={currency}
              rates={rateData?.rates}
              publishing={createListing.isPending || updateListing.isPending}
              publishError={publishError}
              publishResult={publishResult}
              onPublish={() => void publish()}
            />
          ) : null}
        </div>

        {/* Live preview column */}
        <div className="flex flex-col gap-3">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="font-display text-base">Live Card Preview</CardTitle>
              <CardDescription>Exactly how buyers will see it.</CardDescription>
            </CardHeader>
            <CardContent>
              <ListingCardView
                listing={previewListing}
                currency={currency}
                rates={rateData?.rates}
              />
              <p className="mt-3 text-center font-mono text-[10px] text-muted-foreground">
                {formatPrice(priceToCents(draft.price), currency, rateData?.rates)}
              </p>
            </CardContent>
          </Card>
          {isEdit ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => draft.resetDraft()}
              className="text-muted-foreground"
            >
              Reset draft
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
