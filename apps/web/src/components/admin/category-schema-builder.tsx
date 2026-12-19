"use client";

/**
 * Visual Dynamic `attributeSchema` Builder — the admin-only editor for a
 * category's declarative attribute definitions. Add, edit, reorder, and
 * remove fields (key, label, type, required, filterable, select options,
 * numeric bounds) with a live preview of exactly how the storefront post
 * form will render them. The emitted array validates against the core
 * `buildCategoryAttributeSchema` Zod v4 compiler.
 */
import type { CategoryAttributeDef } from "@opentrove/db";
import { ArrowDown, ArrowUp, Eye, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

const FIELD_TYPES = ["text", "number", "select", "boolean"] as const;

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

export function CategorySchemaBuilder({
  value,
  onChange,
}: Readonly<{
  value: CategoryAttributeDef[];
  onChange: (defs: CategoryAttributeDef[]) => void;
}>) {
  const [previewValues, setPreviewValues] = useState<Record<string, string | boolean>>({});

  const update = (index: number, patch: Partial<CategoryAttributeDef>) => {
    onChange(value.map((def, i) => (i === index ? { ...def, ...patch } : def)));
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(target, 0, moved);
    onChange(next);
  };

  return (
    <div className="space-y-4">
      {/* Field editors */}
      <div className="space-y-3">
        {value.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No attributes yet — add one below or start from a preset.
          </p>
        ) : null}
        {value.map((def, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: two defs can share a key mid-edit, so the composite key is required
          <div key={`${def.key}-${index}`} className="rounded-xl border border-border p-3">
            <div className="flex items-start gap-2">
              <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <div className="block">
                  <Label
                    htmlFor={`attr-key-${index}`}
                    className="mb-1 block text-[10px] font-semibold tracking-wide text-muted-foreground uppercase"
                  >
                    Key
                  </Label>
                  <Input
                    id={`attr-key-${index}`}
                    value={def.key}
                    onChange={(event) =>
                      update(index, {
                        key: event.target.value.toLowerCase().replaceAll(/[^a-z0-9_]/g, "_"),
                      })
                    }
                    className="h-8 font-mono text-xs"
                  />
                </div>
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
                    onChange={(event) => update(index, { label: event.target.value })}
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
                      update(index, { type: type as CategoryAttributeDef["type"] })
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
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                >
                  <ArrowUp aria-hidden="true" className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={`Move ${def.label} down`}
                  onClick={() => move(index, 1)}
                  disabled={index === value.length - 1}
                >
                  <ArrowDown aria-hidden="true" className="size-3.5" />
                </Button>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="flex items-center gap-1.5 text-xs">
                <Checkbox
                  checked={def.required === true}
                  onCheckedChange={(checked) => update(index, { required: checked === true })}
                  aria-label={`${def.label} required`}
                />
                Required
              </span>
              <span className="flex items-center gap-1.5 text-xs">
                <Checkbox
                  checked={def.filterable === true}
                  onCheckedChange={(checked) => update(index, { filterable: checked === true })}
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
                      update(index, {
                        options: event.target.value
                          .split(",")
                          .map((option) => option.trim())
                          .filter((option) => option.length > 0),
                      })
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
                      update(index, {
                        min: event.target.value === "" ? undefined : Number(event.target.value),
                      })
                    }
                    aria-label={`${def.label} minimum`}
                    className="h-8 w-20 text-xs"
                    placeholder="min"
                  />
                  <Input
                    type="number"
                    value={def.max ?? ""}
                    onChange={(event) =>
                      update(index, {
                        max: event.target.value === "" ? undefined : Number(event.target.value),
                      })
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
                onClick={() => onChange(value.filter((_, i) => i !== index))}
                aria-label={`Remove ${def.label}`}
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
                Remove
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* Add controls */}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          className="h-8"
          onClick={() => onChange([...value, blankDef()])}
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
            disabled={value.some((def) => def.key === preset.key)}
            onClick={() => onChange([...value, { ...preset }])}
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
          {value.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground sm:col-span-2">
              The preview updates as you add fields
            </p>
          ) : (
            value.map((def) => (
              <div key={`preview-${def.key}`} className="space-y-1.5">
                <span className="text-sm font-medium">
                  {def.label}
                  {def.required ? <span className="ml-0.5 text-destructive">*</span> : null}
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
                    placeholder={def.type === "number" ? "0" : `Enter ${def.label.toLowerCase()}`}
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
    </div>
  );
}
