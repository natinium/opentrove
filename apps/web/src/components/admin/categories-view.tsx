"use client";

/**
 * `/admin/categories` — Categories & Visual Dynamic Schema Builder: a grid
 * of every category (active switch, fees, live listing count) plus
 * create/edit dialogs embedding the visual `attributeSchema` builder.
 * Saves hit Postgres through `POST/PATCH /api/v1/admin/categories` and are
 * instantly visible on `/post` and the `/?category=…` filter facets.
 */
import type { AdminCategoryRecord } from "@opentrove/client";
import type { CategoryAttributeDef } from "@opentrove/db";
import { useMutation } from "@tanstack/react-query";
import { Boxes, Pencil, Plus, Tags } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import {
  CategorySchemaBuilder,
  type SchemaBuilderHandle,
} from "@/components/admin/category-schema-builder";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useAdminCategories, useInvalidateAdmin } from "@/hooks/api/admin";
import { api } from "@/lib/api-client";
import { categoryIcon } from "@/lib/category-icons";

/** Dialog state for creating or editing one category. */
interface CategoryDraft {
  id: string | null;
  slug: string;
  name: string;
  description: string;
  icon: string;
  postFee: string;
  featuredFee: string;
  isActive: boolean;
  attributeSchema: CategoryAttributeDef[];
  /** 9C-6: the persisted schema — keys listed here trigger the impact guard. */
  savedAttributeSchema: CategoryAttributeDef[];
}

const EMPTY_DRAFT: CategoryDraft = {
  id: null,
  slug: "",
  name: "",
  description: "",
  icon: "package",
  postFee: "0",
  featuredFee: "900",
  isActive: true,
  attributeSchema: [],
  savedAttributeSchema: [],
};

export function CategoriesView() {
  const { data, isPending } = useAdminCategories();
  const invalidate = useInvalidateAdmin();
  const [draft, setDraft] = useState<CategoryDraft | null>(null);
  const builderRef = useRef<SchemaBuilderHandle>(null);

  const saveMutation = useMutation({
    mutationFn: async (input: CategoryDraft) => {
      const fees = {
        postFeeCents: Math.round(Number(input.postFee || "0") * 100),
        featuredFeeCents: Math.round(Number(input.featuredFee || "0") * 100),
      };
      if (input.id) {
        return api.admin.updateCategory(input.id, {
          name: input.name,
          description: input.description || null,
          icon: input.icon,
          ...fees,
          isActive: input.isActive,
          attributeSchema: input.attributeSchema,
        });
      }
      return api.admin.createCategory({
        slug: input.slug,
        name: input.name,
        description: input.description || undefined,
        icon: input.icon,
        ...fees,
        attributeSchema: input.attributeSchema,
      });
    },
    onSuccess: (result, input) => {
      toast.success(
        input.id
          ? `Category ${result.category.name} updated`
          : `Category ${result.category.name} created`,
      );
      invalidate([["admin", "categories"], ["categories"]]);
      setDraft(null);
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Save failed"),
  });

  const toggleActive = useMutation({
    mutationFn: (category: AdminCategoryRecord) =>
      api.admin.updateCategory(category.id, { isActive: !category.isActive }),
    onSuccess: (result) => {
      invalidate([["admin", "categories"], ["categories"]]);
      toast.success(`${result.category.name} ${result.category.isActive ? "activated" : "hidden"}`);
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Toggle failed"),
  });

  const openEdit = (category: AdminCategoryRecord) => {
    setDraft({
      id: category.id,
      slug: category.slug,
      name: category.name,
      description: category.description ?? "",
      icon: category.icon,
      postFee: (category.postFeeCents / 100).toFixed(2),
      featuredFee: (category.featuredFeeCents / 100).toFixed(2),
      isActive: category.isActive,
      attributeSchema: [...category.attributeSchema],
      savedAttributeSchema: [...category.attributeSchema],
    });
  };

  return (
    <div>
      <AdminPageHeader
        title="Categories & Schemas"
        description="Every marketplace category with its dynamic attribute schema — edits go live immediately on the post form and search facets."
        actions={
          <Button size="sm" onClick={() => setDraft({ ...EMPTY_DRAFT })}>
            <Plus aria-hidden="true" className="size-4" />
            New Category
          </Button>
        }
      />

      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed-count skeleton placeholders
            <Skeleton key={index} className="h-40 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(data?.items ?? []).map((category) => {
            const Icon = categoryIcon(category.icon);
            return (
              <Card key={category.id} className={category.isActive ? undefined : "opacity-60"}>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <Icon aria-hidden="true" className="size-4 text-indigo-500" />
                      {category.name}
                    </span>
                    <Switch
                      checked={category.isActive}
                      onCheckedChange={() => toggleActive.mutate(category)}
                      aria-label={`Toggle ${category.name} visibility`}
                    />
                  </CardTitle>
                  <CardDescription className="font-mono text-xs">{category.slug}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="line-clamp-2 min-h-10 text-sm text-muted-foreground">
                    {category.description ?? "No description."}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="secondary" className="text-[10px]">
                      <Boxes aria-hidden="true" className="mr-1 size-3" />
                      {category.listingsCount} live
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      <Tags aria-hidden="true" className="mr-1 size-3" />
                      {category.attributeSchema.length} fields
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      Post ${(category.postFeeCents / 100).toFixed(0)} · Featured $
                      {(category.featuredFeeCents / 100).toFixed(0)}
                    </Badge>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => openEdit(category)}
                  >
                    <Pencil aria-hidden="true" className="size-3.5" />
                    Edit & Schema
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / edit dialog with the visual schema builder */}
      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-h-[85dvh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{draft?.id ? `Edit ${draft.name}` : "New category"}</DialogTitle>
            <DialogDescription>
              Attribute fields defined here render on the seller post form and power search facets
              instantly after saving.
            </DialogDescription>
          </DialogHeader>
          {draft ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {!draft.id ? (
                  <div className="block">
                    <Label
                      htmlFor="draft-slug"
                      className="mb-1 block text-xs font-semibold text-muted-foreground"
                    >
                      Slug (kebab-case)
                    </Label>
                    <Input
                      id="draft-slug"
                      value={draft.slug}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          slug: event.target.value.toLowerCase().replaceAll(/[^a-z0-9-]/g, "-"),
                        })
                      }
                      placeholder="e.g. cameras"
                    />
                  </div>
                ) : null}
                <div className="block">
                  <Label
                    htmlFor="draft-name"
                    className="mb-1 block text-xs font-semibold text-muted-foreground"
                  >
                    Name
                  </Label>
                  <Input
                    id="draft-name"
                    value={draft.name}
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                    placeholder="e.g. Cameras & Lenses"
                  />
                </div>
                <div className="block">
                  <Label
                    htmlFor="draft-description"
                    className="mb-1 block text-xs font-semibold text-muted-foreground"
                  >
                    Description
                  </Label>
                  <Input
                    id="draft-description"
                    value={draft.description}
                    onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                    placeholder="Short storefront blurb"
                  />
                </div>
                <div className="block">
                  <Label
                    htmlFor="draft-icon"
                    className="mb-1 block text-xs font-semibold text-muted-foreground"
                  >
                    Lucide icon name
                  </Label>
                  <Input
                    id="draft-icon"
                    value={draft.icon}
                    onChange={(event) => setDraft({ ...draft, icon: event.target.value })}
                    placeholder="camera"
                  />
                </div>
                <div className="block">
                  <Label
                    htmlFor="draft-post-fee"
                    className="mb-1 block text-xs font-semibold text-muted-foreground"
                  >
                    Post fee (USD)
                  </Label>
                  <Input
                    id="draft-post-fee"
                    type="number"
                    min={0}
                    value={draft.postFee}
                    onChange={(event) => setDraft({ ...draft, postFee: event.target.value })}
                  />
                </div>
                <div className="block">
                  <Label
                    htmlFor="draft-featured-fee"
                    className="mb-1 block text-xs font-semibold text-muted-foreground"
                  >
                    Featured fee (USD)
                  </Label>
                  <Input
                    id="draft-featured-fee"
                    type="number"
                    min={0}
                    value={draft.featuredFee}
                    onChange={(event) => setDraft({ ...draft, featuredFee: event.target.value })}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border p-3">
                <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Dynamic attribute schema
                </p>
                <CategorySchemaBuilder
                  key={draft.id ?? "new"}
                  ref={builderRef}
                  value={draft.attributeSchema}
                  onChange={(defs) => setDraft({ ...draft, attributeSchema: defs })}
                  savedSchema={draft.savedAttributeSchema}
                  categoryId={draft.id}
                />
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button
              disabled={
                !draft ||
                draft.name.trim().length < 2 ||
                (!draft.id && draft.slug.trim().length < 2) ||
                saveMutation.isPending
              }
              onClick={async () => {
                if (!draft) return;
                // 9C-6: the schema array re-validates (Zod v4) before save;
                // null means the builder reported errors — stay open.
                const defs = (await builderRef.current?.submit()) ?? draft.attributeSchema;
                saveMutation.mutate({ ...draft, attributeSchema: defs });
              }}
            >
              {draft?.id ? "Save changes" : "Create category"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
