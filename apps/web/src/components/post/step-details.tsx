"use client";

import type { CategoryItem, LocationItem, SupportedCurrency } from "@opentrove/client";
/**
 * Wizard step 1 — the details: headline, category, condition, price (USD
 * base with live converted preview), Negotiable OBO, location, and the
 * DYNAMIC category attribute fields compiled from
 * `buildCategoryAttributeSchema` (Zod v4).
 */
import { useForm } from "@tanstack/react-form";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { conditionLabel, formatPrice, type RateTable } from "@/lib/format";
import {
  LISTING_CONDITIONS,
  priceToCents,
  stepOneSchema,
  validateAttributes,
} from "@/lib/post-wizard-validation";
import { useDraftListingStore } from "@/stores/draft-listing-store";

export interface StepDetailsOutcome {
  attributeErrors: Record<string, string>;
}

export function StepDetails({
  categories,
  locations,
  currency,
  rates,
  onValidated,
}: Readonly<{
  categories: CategoryItem[];
  locations: LocationItem[];
  currency: SupportedCurrency;
  rates: RateTable;
  onValidated?: (outcome: StepDetailsOutcome) => void;
}>) {
  const draft = useDraftListingStore();
  const activeCategory = categories.find((category) => category.id === draft.categoryId);

  const form = useForm({
    defaultValues: {
      title: draft.title,
      categoryId: draft.categoryId,
      condition: draft.condition,
      price: draft.price,
      negotiable: draft.negotiable,
      locationId: draft.locationId ?? "",
      attributes: { ...draft.attributes } as Record<string, string | number | boolean>,
    },
    validators: { onSubmit: stepOneSchema },
    onSubmit: async ({ value }) => {
      const { typed, errors } = validateAttributes(activeCategory, value.attributes);
      if (Object.keys(errors).length > 0) {
        onValidated?.({ attributeErrors: errors });
        return;
      }
      // Persist the step into the draft store (localStorage) and advance.
      draft.setField("title", value.title);
      draft.setField("categoryId", value.categoryId);
      draft.setField("condition", value.condition);
      draft.setField("price", value.price);
      draft.setField("negotiable", value.negotiable);
      draft.setField("locationId", value.locationId || null);
      draft.setField("attributes", typed);
      onValidated?.({ attributeErrors: {} });
      draft.setStep(2);
    },
  });

  return (
    <form
      className="flex flex-col gap-4"
      data-testid="post-step-details"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="title">
        {(field) => (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wizard-title">Headline</Label>
            <Input
              id="wizard-title"
              placeholder="MacBook Pro M4 Max — Sealed"
              value={String(field.state.value ?? "")}
              onChange={(event) => field.handleChange(event.target.value)}
              onBlur={field.handleBlur}
            />
            {field.state.meta.errors.length > 0 ? (
              <p role="alert" className="text-xs text-destructive">
                {field.state.meta.errors[0]?.message}
              </p>
            ) : null}
          </div>
        )}
      </form.Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <form.Field name="categoryId">
          {(field) => (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wizard-category">Category</Label>
              <Select
                value={field.state.value || undefined}
                onValueChange={(value) => {
                  field.handleChange(value);
                  // Switching category resets attributes — the fields below
                  // re-render from the new schema.
                  draft.setField("attributes", {});
                  draft.setField("categoryId", value);
                }}
              >
                <SelectTrigger id="wizard-category" className="w-full">
                  <SelectValue placeholder="Pick a category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {field.state.meta.errors.length > 0 ? (
                <p role="alert" className="text-xs text-destructive">
                  {field.state.meta.errors[0]?.message}
                </p>
              ) : null}
            </div>
          )}
        </form.Field>

        <form.Field name="condition">
          {(field) => (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wizard-condition">Condition</Label>
              <Select
                value={field.state.value}
                onValueChange={(value) =>
                  field.handleChange(value as (typeof LISTING_CONDITIONS)[number])
                }
              >
                <SelectTrigger id="wizard-condition" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LISTING_CONDITIONS.map((condition) => (
                    <SelectItem key={condition} value={condition}>
                      {conditionLabel(condition)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </form.Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <form.Field name="price">
          {(field) => {
            const usdCents = priceToCents(String(field.state.value ?? ""));
            return (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="wizard-price">Price (USD base)</Label>
                <Input
                  id="wizard-price"
                  inputMode="decimal"
                  placeholder="2899 or leave blank for Contact for Price"
                  value={String(field.state.value ?? "")}
                  onChange={(event) => field.handleChange(event.target.value)}
                  onBlur={field.handleBlur}
                />
                <p className="text-[11px] text-muted-foreground">
                  {usdCents !== null
                    ? `≈ ${formatPrice(usdCents, currency, rates)} in your display currency`
                    : "Blank renders as Contact for Price"}
                </p>
                {field.state.meta.errors.length > 0 ? (
                  <p role="alert" className="text-xs text-destructive">
                    {field.state.meta.errors[0]?.message}
                  </p>
                ) : null}
              </div>
            );
          }}
        </form.Field>

        <form.Field name="locationId">
          {(field) => (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wizard-location">Location</Label>
              <Select
                value={field.state.value || undefined}
                onValueChange={(value) => field.handleChange(value)}
              >
                <SelectTrigger id="wizard-location" className="w-full">
                  <SelectValue placeholder="Pick a location" />
                </SelectTrigger>
                <SelectContent>
                  {locations.map((location) => (
                    <SelectItem key={location.id} value={location.id}>
                      {location.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {field.state.meta.errors.length > 0 ? (
                <p role="alert" className="text-xs text-destructive">
                  {field.state.meta.errors[0]?.message}
                </p>
              ) : null}
            </div>
          )}
        </form.Field>
      </div>

      <form.Field name="negotiable">
        {(field) => (
          <span className="flex cursor-pointer items-center gap-3 rounded-xl border border-border/70 px-3.5 py-3">
            <Switch
              id="wizard-negotiable"
              checked={field.state.value}
              onCheckedChange={(checked) => field.handleChange(checked)}
            />
            <Label htmlFor="wizard-negotiable" className="cursor-pointer">
              Negotiable (OBO)
              <span className="block text-xs font-normal text-muted-foreground">
                Buyers can make offers below your price.
              </span>
            </Label>
          </span>
        )}
      </form.Field>

      {/* Dynamic category attribute fields */}
      {(activeCategory?.attributeSchema ?? []).length > 0 ? (
        <div className="rounded-xl border border-border/70 p-4">
          <p className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {activeCategory?.name ?? "Category"} details
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {(activeCategory?.attributeSchema ?? []).map((def) => (
              <form.Field key={def.key} name={`attributes.${def.key}`}>
                {(attributeField) => {
                  const error = attributeField.state.meta.errors[0]?.message;
                  const value = attributeField.state.value;
                  return def.type === "select" && def.options?.length ? (
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`attr-${def.key}`}>
                        {def.label}
                        {def.required ? " *" : ""}
                      </Label>
                      <Select
                        value={value !== undefined && value !== "" ? String(value) : undefined}
                        onValueChange={(selected) => attributeField.handleChange(selected)}
                      >
                        <SelectTrigger id={`attr-${def.key}`} className="w-full">
                          <SelectValue placeholder={def.label} />
                        </SelectTrigger>
                        <SelectContent>
                          {def.options.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {error ? (
                        <p role="alert" className="text-xs text-destructive">
                          {error}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`attr-${def.key}`}>
                        {def.label}
                        {def.required ? " *" : ""}
                      </Label>
                      <Input
                        id={`attr-${def.key}`}
                        type={def.type === "number" ? "number" : "text"}
                        inputMode={def.type === "number" ? "numeric" : undefined}
                        placeholder={def.helpText ?? def.label}
                        min={def.type === "number" ? def.min : undefined}
                        max={def.type === "number" ? def.max : undefined}
                        value={value === undefined || value === null ? "" : String(value)}
                        onChange={(event) =>
                          attributeField.handleChange(
                            def.type === "number" && event.target.value !== ""
                              ? Number(event.target.value)
                              : event.target.value,
                          )
                        }
                        onBlur={attributeField.handleBlur}
                      />
                      {error ? (
                        <p role="alert" className="text-xs text-destructive">
                          {error}
                        </p>
                      ) : null}
                    </div>
                  );
                }}
              </form.Field>
            ))}
          </div>
        </div>
      ) : null}

      <Button type="submit" className="royal-gradient ml-auto border-0 text-primary-foreground">
        Continue
        <ChevronRight aria-hidden="true" className="size-4" />
      </Button>
    </form>
  );
}
