"use client";

import type { CategoryAttributeImpact } from "@opentrove/client";
/**
 * Visual Dynamic `attributeSchema` Builder — the admin-only editor for a
 * category's declarative attribute definitions (9C-6 v2).
 *
 * Backed by TanStack Form v1 with the `attributes` field declared in
 * `mode="array"` and validated by Zod v4 on submit (snake_case keys,
 * select-option presence, duplicate-key rejection). Every edit streams up
 * through `onChange` exactly like before, so the category dialog keeps its
 * controlled save flow; `ref.submit()` re-validates and returns the final
 * `CategoryAttributeDef[]` (or null when invalid).
 *
 * Impact guard: removing or renaming an attribute that exists on the
 * SAVED schema first fetches
 * `GET /api/v1/admin/categories/{id}/impact?key=…` and shows the
 * "N active listings currently store this attribute" confirmation, so the
 * editor sees the data-loss blast radius before orphaning stored keys.
 */
import type { CategoryAttributeDef } from "@opentrove/db";
import { useForm } from "@tanstack/react-form";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Eye, Plus, Trash2 } from "lucide-react";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldContent, FieldLabel } from "@/components/ui/field";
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
import { api } from "@/lib/api-client";

const FIELD_TYPES = ["text", "number", "select", "boolean"] as const;

/** Zod v4: one attribute definition, exactly what the core compiler accepts. */
const attributeDefSchema = z.object({
  key: z
    .string()
    .min(1, "Key is required")
    .regex(/^[a-z0-9_]+$/, "snake_case key (a-z, 0-9, _)"),
  label: z.string().min(1, "Label is required"),
  type: z.enum(FIELD_TYPES),
  required: z.boolean().optional(),
  filterable: z.boolean().optional(),
  options: z.array(z.string()).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
});

/** Zod v4: the whole schema array — rejects duplicate machine keys. */
const builderSchema = z.object({
  attributes: z.array(attributeDefSchema).superRefine((defs, ctx) => {
    const seen = new Set<string>();
    defs.forEach((def, index) => {
      if (seen.has(def.key)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate key "${def.key}"`,
          path: [index, "key"],
        });
      }
      seen.add(def.key);
      if (def.type === "select" && (def.options ?? []).length === 0) {
        ctx.addIssue({
          code: "custom",
          message: "Select fields need at least one option",
          path: [index, "label"],
        });
      }
    });
  }),
});

/** Human presets for common marketplace attributes. */
const PRESETS: Array<Pick<CategoryAttributeDef, "key" | "label" | "type">> = [
  { key: "year", label: "Year", type: "number" },
  { key: "mileage", label: "Mileage (km)", type: "number" },
  { key: "transmission", label: "Transmission", type: "select" },
  { key: "title_status", label: "Title Status", type: "select" },
  { key: "battery_health", label: "Battery Health (%)", type: "number" },
  { key: "warranty", label: "Under Warranty", type: "boolean" },
];

/** A blank definition with a unique client-side key. */
function blankDef(): CategoryAttributeDef {
  return { key: `attr_${Date.now().toString(36)}`, label: "New Attribute", type: "text" };
}

/** Imperative handle so the parent dialog can validate before saving. */
export interface SchemaBuilderHandle {
  /** Validates the whole array (Zod v4) and resolves to the final defs, or null when invalid. */
  submit: () => Promise<CategoryAttributeDef[] | null>;
}

/** Pending impact-guard decision (remove or rename of a saved key). */
interface GuardRequest {
  kind: "remove" | "rename";
  index: number;
  /** The OLD machine key whose stored listings the impact query counts. */
  key: string;
  /** For renames: the new key to apply on confirm. */
  to?: string;
}

export interface CategorySchemaBuilderProps {
  value: CategoryAttributeDef[];
  onChange: (defs: CategoryAttributeDef[]) => void;
  /** The persisted schema — keys listed here trigger the impact guard. */
  savedSchema: CategoryAttributeDef[];
  /** Category id for the impact endpoint (null = new category, no guard). */
  categoryId: string | null;
}

export const CategorySchemaBuilder = forwardRef<SchemaBuilderHandle, CategorySchemaBuilderProps>(
  function CategorySchemaBuilder({ value, onChange, savedSchema, categoryId }, ref) {
    const [previewValues, setPreviewValues] = useState<Record<string, string | boolean>>({});
    const [guard, setGuard] = useState<GuardRequest | null>(null);
    const submittedRef = useRef<CategoryAttributeDef[] | null>(null);

    const form = useForm({
      defaultValues: { attributes: value },
      validators: { onSubmit: builderSchema },
      onSubmit: ({ value: formValue }) => {
        submittedRef.current = formValue.attributes;
      },
    });

    useImperativeHandle(ref, () => ({
      submit: async (): Promise<CategoryAttributeDef[] | null> => {
        submittedRef.current = null;
        await form.handleSubmit();
        const finalDefs = submittedRef.current;
        if (finalDefs) {
          onChange(finalDefs);
          return finalDefs;
        }
        return null;
      },
    }));

    const savedKeys = new Set(savedSchema.map((def) => def.key));

    return (
      <div className="space-y-4">
        <form.Field name="attributes" mode="array">
          {(field) => {
            const defs = field.state.value;
            const arrayError = field.state.meta.errors?.[0];

            /** Applies the next array to the form (mode="array" field) and streams it up. */
            const apply = (next: CategoryAttributeDef[]) => {
              const previous = field.state.value;
              field.setValue(next);
              // TanStack v1 keeps field-meta errors for array indices that no
              // longer exist after a shrink; clear them so handleSubmit does
              // not fail on orphaned metas (submit is still schema-driven).
              if (next.length < previous.length) {
                for (let i = next.length; i < previous.length; i++) {
                  field.form.setFieldMeta(`attributes[${i}].key`, (meta) => ({
                    ...meta,
                    errors: [],
                    errorMap: {},
                    errorSourceMap: {},
                    isValid: true,
                  }));
                }
              }
              onChange(next);
            };

            /** Removes an attribute — guarded when the key is stored by listings. */
            const requestRemove = (index: number) => {
              const def = defs[index];
              if (!def) return;
              if (categoryId && savedKeys.has(def.key)) {
                setGuard({ kind: "remove", index, key: def.key });
                return;
              }
              apply(defs.filter((_, i) => i !== index));
            };

            /** Renames an attribute key — guarded when the OLD key is stored. */
            const requestRename = (index: number, nextKey: string) => {
              const def = defs[index];
              if (!def) return;
              const clean = nextKey.toLowerCase().replaceAll(/[^a-z0-9_]/g, "_");
              if (categoryId && savedKeys.has(def.key) && clean !== def.key) {
                setGuard({ kind: "rename", index, key: def.key, to: clean });
                return;
              }
              apply(defs.map((item, i) => (i === index ? { ...item, key: clean } : item)));
            };

            const confirmGuard = () => {
              if (!guard) return;
              if (guard.kind === "remove") {
                apply(defs.filter((_, i) => i !== guard.index));
              } else if (guard.to !== undefined) {
                apply(
                  defs.map((item, i) =>
                    i === guard.index ? { ...item, key: guard.to ?? item.key } : item,
                  ),
                );
              }
              setGuard(null);
            };

            return (
              <>
                {typeof arrayError === "string" ? (
                  <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 text-xs text-rose-600 dark:text-rose-400">
                    {arrayError}
                  </p>
                ) : null}
                {/* Field editors */}
                <div className="space-y-3">
                  {defs.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                      No attributes yet — add one below or start from a preset.
                    </p>
                  ) : null}
                  {defs.map((def, index) => {
                    const duplicate = defs.filter((item) => item.key === def.key).length > 1;
                    return (
                      // biome-ignore lint/suspicious/noArrayIndexKey: two defs can share a key mid-edit, so the composite key is required
                      <div
                        key={`${def.key}-{index}`}
                        className="rounded-xl border border-border p-3"
                      >
                        <div className="flex items-start gap-2">
                          <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
                            <Field data-invalid={duplicate ? true : undefined}>
                              <FieldLabel
                                htmlFor={`attr-key-${index}`}
                                className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase"
                              >
                                Key
                              </FieldLabel>
                              <FieldContent>
                                <Input
                                  id={`attr-key-${index}`}
                                  value={def.key}
                                  onChange={(event) => requestRename(index, event.target.value)}
                                  className="h-8 font-mono text-xs"
                                  aria-invalid={duplicate || undefined}
                                />
                                {duplicate ? (
                                  <p className="text-xs text-destructive">
                                    Another field already uses this key
                                  </p>
                                ) : null}
                              </FieldContent>
                            </Field>
                            <div className="block">
                              <Label
                                htmlFor={`attr-label-${index}`}
                                className="mb-1 block text-[10px] font-semibold tracking-wide text-muted-foreground uppercase"
                              >
                                Label
                              </Label>
                              <Input
                                id={`attr-label-${index}`}
                                value={def.label}
                                onChange={(event) =>
                                  apply(
                                    defs.map((item, i) =>
                                      i === index ? { ...item, label: event.target.value } : item,
                                    ),
                                  )
                                }
                                className="h-8 text-xs"
                              />
                            </div>
                            <div className="block">
                              <span className="mb-1 block text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                                Type
                              </span>
                              <Select
                                value={def.type}
                                onValueChange={(type) =>
                                  apply(
                                    defs.map((item, i) =>
                                      i === index
                                        ? { ...item, type: type as CategoryAttributeDef["type"] }
                                        : item,
                                    ),
                                  )
                                }
                              >
                                <SelectTrigger
                                  size="sm"
                                  className="h-8 w-28"
                                  aria-label={`Attribute ${index + 1} type`}
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {FIELD_TYPES.map((type) => (
                                    <SelectItem key={type} value={type} className="capitalize">
                                      {type}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-col gap-1 pt-5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              aria-label={`Move ${def.label} up`}
                              onClick={() => {
                                if (index <= 0) return;
                                const next = [...defs];
                                const moved = next.splice(index, 1)[0];
                                if (moved) next.splice(index - 1, 0, moved);
                                apply(next);
                              }}
                              disabled={index === 0}
                            >
                              <ArrowUp aria-hidden="true" className="size-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              aria-label={`Move ${def.label} down`}
                              onClick={() => {
                                if (index >= defs.length - 1) return;
                                const next = [...defs];
                                const moved = next.splice(index, 1)[0];
                                if (moved) next.splice(index + 1, 0, moved);
                                apply(next);
                              }}
                              disabled={index === defs.length - 1}
                            >
                              <ArrowDown aria-hidden="true" className="size-3.5" />
                            </Button>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                          <span className="flex items-center gap-1.5 text-xs">
                            <Checkbox
                              checked={def.required === true}
                              onCheckedChange={(checked) =>
                                apply(
                                  defs.map((item, i) =>
                                    i === index ? { ...item, required: checked === true } : item,
                                  ),
                                )
                              }
                              aria-label={`${def.label} required`}
                            />
                            Required
                          </span>
                          <span className="flex items-center gap-1.5 text-xs">
                            <Checkbox
                              checked={def.filterable === true}
                              onCheckedChange={(checked) =>
                                apply(
                                  defs.map((item, i) =>
                                    i === index ? { ...item, filterable: checked === true } : item,
                                  ),
                                )
                              }
                              aria-label={`${def.label} filterable`}
                            />
                            Filterable facet
                          </span>

                          {def.type === "select" ? (
                            <label
                              htmlFor={`attr-options-${index}`}
                              className="flex min-w-56 flex-1 items-center gap-1.5 text-xs"
                            >
                              Options (comma-separated)
                              <Input
                                value={(def.options ?? []).join(", ")}
                                onChange={(event) =>
                                  apply(
                                    defs.map((item, i) =>
                                      i === index
                                        ? {
                                            ...item,
                                            options: event.target.value
                                              .split(",")
                                              .map((option) => option.trim())
                                              .filter((option) => option.length > 0),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                id={`attr-options-${index}`}
                                className="h-8 flex-1 text-xs"
                                placeholder="Manual, Automatic, CVT"
                              />
                            </label>
                          ) : null}

                          {def.type === "number" ? (
                            <span className="flex items-center gap-1.5 text-xs">
                              Bounds
                              <Input
                                type="number"
                                value={def.min ?? ""}
                                onChange={(event) =>
                                  apply(
                                    defs.map((item, i) =>
                                      i === index
                                        ? {
                                            ...item,
                                            min:
                                              event.target.value === ""
                                                ? undefined
                                                : Number(event.target.value),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                aria-label={`${def.label} minimum`}
                                className="h-8 w-20 text-xs"
                                placeholder="min"
                              />
                              <Input
                                type="number"
                                value={def.max ?? ""}
                                onChange={(event) =>
                                  apply(
                                    defs.map((item, i) =>
                                      i === index
                                        ? {
                                            ...item,
                                            max:
                                              event.target.value === ""
                                                ? undefined
                                                : Number(event.target.value),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                aria-label={`${def.label} maximum`}
                                className="h-8 w-20 text-xs"
                                placeholder="max"
                              />
                            </span>
                          ) : null}

                          <Button
                            variant="ghost"
                            size="sm"
                            className="ml-auto h-7 text-xs text-destructive hover:text-destructive"
                            onClick={() => requestRemove(index)}
                            aria-label={`Remove ${def.label}`}
                          >
                            <Trash2 aria-hidden="true" className="size-3.5" />
                            Remove
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add controls */}
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8"
                    onClick={() => apply([...defs, blankDef()])}
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    Add field
                  </Button>
                  {PRESETS.map((preset) => (
                    <Button
                      key={preset.key}
                      size="sm"
                      variant="ghost"
                      className="h-8 text-xs"
                      disabled={defs.some((item) => item.key === preset.key)}
                      onClick={() => apply([...defs, { ...preset }])}
                    >
                      <Plus aria-hidden="true" className="size-3.5" />
                      {preset.label}
                    </Button>
                  ))}
                </div>

                {/* Live preview */}
                <div>
                  <Separator className="my-3" />
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <Eye aria-hidden="true" className="size-3.5" />
                    Live preview — how sellers see it on /post
                  </p>
                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-dashed border-border p-3 sm:grid-cols-2">
                    {defs.length === 0 ? (
                      <p className="py-4 text-center text-sm text-muted-foreground sm:col-span-2">
                        The preview updates as you add fields
                      </p>
                    ) : (
                      defs.map((def) => (
                        <div key={`preview-${def.key}`} className="space-y-1.5">
                          <span className="text-sm font-medium">
                            {def.label}
                            {def.required ? (
                              <span className="ml-0.5 text-destructive">*</span>
                            ) : null}
                          </span>
                          {def.type === "select" ? (
                            <Select
                              value={(previewValues[def.key] as string) ?? ""}
                              onValueChange={(next) =>
                                setPreviewValues((previous) => ({ ...previous, [def.key]: next }))
                              }
                            >
                              <SelectTrigger size="sm" className="h-9" aria-label={def.label}>
                                <SelectValue placeholder={`Choose ${def.label.toLowerCase()}`} />
                              </SelectTrigger>
                              <SelectContent>
                                {(def.options ?? []).map((option) => (
                                  <SelectItem key={option} value={option}>
                                    {option}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : def.type === "boolean" ? (
                            <span className="flex items-center gap-2 text-sm">
                              <Checkbox
                                checked={previewValues[def.key] === true}
                                onCheckedChange={(checked) =>
                                  setPreviewValues((previous) => ({
                                    ...previous,
                                    [def.key]: checked === true,
                                  }))
                                }
                                aria-label={def.label}
                              />
                              Yes
                            </span>
                          ) : (
                            <Input
                              type={def.type === "number" ? "number" : "text"}
                              value={(previewValues[def.key] as string) ?? ""}
                              onChange={(event) =>
                                setPreviewValues((previous) => ({
                                  ...previous,
                                  [def.key]: event.target.value,
                                }))
                              }
                              placeholder={
                                def.type === "number" ? "0" : `Enter ${def.label.toLowerCase()}`
                              }
                              aria-label={def.label}
                              className="h-9"
                              min={def.min}
                              max={def.max}
                            />
                          )}
                          {def.filterable ? (
                            <Badge variant="secondary" className="text-[10px]">
                              Search facet
                            </Badge>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* 9C-6 impact guard dialog (inside the array field so the
                    confirm action can apply to it). */}
                <AttributeImpactGuardDialog
                  guard={guard}
                  categoryId={categoryId}
                  onConfirm={() => confirmGuard()}
                  onCancel={() => setGuard(null)}
                />
              </>
            );
          }}
        </form.Field>
      </div>
    );
  },
);

/** 9C-6 impact guard: "N active listings currently store this attribute". */
function AttributeImpactGuardDialog({
  guard,
  categoryId,
  onConfirm,
  onCancel,
}: Readonly<{
  guard: GuardRequest | null;
  categoryId: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}>) {
  const impact = useQuery({
    queryKey: ["admin", "category-impact", categoryId, guard?.key ?? ""],
    queryFn: () => api.admin.categoryImpact(categoryId as string, guard?.key as string),
    enabled: Boolean(guard) && Boolean(categoryId),
  });
  const activeCount = impact.data?.active ?? 0;
  const totalCount = impact.data?.total ?? 0;
  return (
    <Dialog
      open={guard !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {guard?.kind === "rename"
              ? `Rename attribute "${guard.key}"?`
              : `Delete attribute "${guard?.key ?? ""}"?`}
          </DialogTitle>
          <DialogDescription data-testid="impact-guard-copy">
            {impact.isPending ? (
              <Skeleton className="h-4 w-64" />
            ) : (
              <>
                <strong>{activeCount} active listings</strong> currently store this attribute (
                {totalCount} total including rejected/expired). Renaming or deleting it orphans the
                stored values on those listings.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={impact.isPending} onClick={onConfirm}>
            <Trash2 aria-hidden="true" className="size-4" />
            {guard?.kind === "rename" ? "Rename anyway" : "Delete anyway"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
