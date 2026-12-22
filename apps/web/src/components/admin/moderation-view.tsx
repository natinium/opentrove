"use client";

import type { AdminListingSummary, ListingStatus } from "@opentrove/client";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import {
  Ban,
  CheckCircle2,
  Copy,
  Eye,
  Flag,
  SearchX,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
/**
 * `/admin/moderation` — the Moderation Queue (v2, Phase 9B). Strict nuqs
 * URL state (`?q=&status=&minRisk=&maxRisk=&page=`), saved operational
 * views, the sticky Risk Inspector, a **keyboard triage layer**
 * (`J`/`K` or `↓`/`↑` move, `A` approve, `R` reject-with-reason, `F` flag,
 * `S` spotlight, `D` mark-duplicate, `?` shortcuts help — suppressed while
 * typing), and TanStack Form v1 + Zod 4 + `<Field>` for the bulk-reject
 * reason.
 */
import { AdminDataTable, type AdminTableColumnDef } from "@/components/admin/admin-data-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AgingBadge } from "@/components/admin/aging-badge";
import { isTypingTarget } from "@/components/admin/keyboard-shortcuts-dialog";
import { REJECT_PRESETS, RiskInspector, riskBadgeClass } from "@/components/admin/risk-inspector";
import { SavedViewsBar } from "@/components/admin/saved-views-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  useAdminListings,
  useBulkModeration,
  useDecideModeration,
  useListingSimilarity,
} from "@/hooks/api/admin";
import { useCurrencyRates } from "@/hooks/api/catalog";
import { usePreferences } from "@/hooks/use-preferences";
import { api } from "@/lib/api-client";
import { formatPrice, timeAgo } from "@/lib/format";
import { moderationTableParsers, useAdminTableState } from "@/lib/table-url-state";
import { cn } from "@/lib/utils";

const STATUS_TABS: Array<{ label: string; value?: ListingStatus }> = [
  { label: "All" },
  { label: "Pending", value: "pending" },
  { label: "Flagged", value: "flagged" },
  { label: "Approved", value: "approved" },
  { label: "Rejected", value: "rejected" },
];

const STATUS_BADGE: Record<string, string> = {
  approved: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  pending: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  flagged: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  rejected: "border-purple-500/40 bg-purple-500/10 text-purple-600 dark:text-purple-400",
  paused: "border-border bg-muted text-muted-foreground",
  sold: "border-indigo-500/40 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  draft: "border-border bg-muted text-muted-foreground",
};

const rejectFormSchema = z.object({
  rejectReason: z.string().trim().min(4, "Give a rejection reason (min 4 chars)").max(500),
});

const duplicateFormSchema = z.object({
  canonicalId: z
    .string()
    .trim()
    .regex(/^AD-\d+$/i, "Use the canonical listing's AD-####"),
});

/** Refocus the underlying table row after dialogs close. */
function refocusRow(rowId: string | null) {
  if (!rowId) return;
  const row = document.querySelector<HTMLElement>(`tr[data-row-id="${rowId}"]`);
  row?.focus();
}

export function ModerationView() {
  const [tableState, patch] = useAdminTableState(moderationTableParsers);
  const { q, status, minRisk, maxRisk, assignee, page } = tableState;
  const { currency } = usePreferences();
  const { data: ratesData } = useCurrencyRates();
  const rates = ratesData?.rates;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkRejectOpen, setBulkRejectOpen] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [duplicatePreset, setDuplicatePreset] = useState("");

  // 9C-4: duplicate cluster + price context for the inspected listing.
  const similarityQuery = useListingSimilarity(selectedId);

  const { data, isPending } = useAdminListings({
    q: q || undefined,
    status: status && status !== "all" ? (status as ListingStatus) : undefined,
    minRisk: minRisk ?? undefined,
    maxRisk: maxRisk ?? undefined,
    assignee: assignee ?? "all",
    sortBy: "riskScore",
    sortDir: "asc",
    page,
    pageSize: 10,
  });

  const decide = useDecideModeration();
  const bulk = useBulkModeration();
  const invalidateListings = useCallback(() => {
    void api.admin.listings({ page: 1, pageSize: 1 }).catch(() => undefined);
  }, []);

  const items = data?.items ?? [];
  const focused =
    items.find((row) => row.publicId === selectedId) ?? (items.length > 0 ? items[0] : undefined);

  const stepQueue = useCallback(
    (direction: 1 | -1) => {
      if (items.length === 0) return;
      const currentIndex = focused
        ? items.findIndex((row) => row.publicId === focused.publicId)
        : -1;
      const next = Math.max(0, Math.min(items.length - 1, currentIndex + direction));
      const target = items[next];
      if (!target) return;
      setSelectedId(target.publicId);
      refocusRow(target.publicId);
    },
    [items, focused],
  );

  const runDecision = useCallback(
    (
      row: Pick<AdminListingSummary, "publicId" | "featured">,
      action: "approve" | "reject" | "flag" | "delete",
      note?: string,
    ) => {
      if (action === "delete") return; // deletion stays bulk-only in the queue
      decide.mutate(
        {
          id: row.publicId,
          body:
            note !== undefined
              ? { action, note }
              : action === "reject"
                ? { action, note: REJECT_PRESETS[0] ?? "Rejected by moderator" }
                : { action },
        },
        {
          onSuccess: (result) => {
            toast.success(`${row.publicId}: ${result.action}`);
            invalidateListings();
          },
          onError: (error: unknown) =>
            toast.error(error instanceof Error ? error.message : "Decision failed"),
        },
      );
    },
    [decide, invalidateListings],
  );

  const toggleSpotlight = useCallback(
    (row: Pick<AdminListingSummary, "publicId" | "featured">) => {
      decide.mutate(
        {
          id: row.publicId,
          body: row.featured ? { action: "unfeature" } : { action: "feature", tier: "featured" },
        },
        {
          onSuccess: (result) => {
            toast.success(
              `${row.publicId}: ${result.action === "feature" ? "spotlight granted" : "placement removed"}`,
            );
            invalidateListings();
          },
          onError: (error: unknown) =>
            toast.error(error instanceof Error ? error.message : "Toggle failed"),
        },
      );
    },
    [decide, invalidateListings],
  );

  // --- Keyboard triage layer (J/K/A/R/F/S/D — ? lives in the shell) -----
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const row = focused;
      if (!row) return;
      switch (event.key.toLowerCase()) {
        case "j":
        case "arrowdown": {
          event.preventDefault();
          stepQueue(1);
          break;
        }
        case "k":
        case "arrowup": {
          event.preventDefault();
          stepQueue(-1);
          break;
        }
        case "a": {
          event.preventDefault();
          runDecision(row, "approve");
          break;
        }
        case "r": {
          event.preventDefault();
          setSelectedId(row.publicId);
          setBulkRejectOpen(true);
          break;
        }
        case "f": {
          event.preventDefault();
          runDecision(row, "flag");
          break;
        }
        case "s": {
          event.preventDefault();
          toggleSpotlight(row);
          break;
        }
        case "d": {
          event.preventDefault();
          setSelectedId(row.publicId);
          setDuplicateOpen(true);
          break;
        }
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focused, stepQueue, runDecision, toggleSpotlight]);

  const runBulk = (action: "approve" | "reject" | "flag" | "delete", note?: string) => {
    const ids = selectedIds;
    if (ids.length === 0) return;
    bulk.mutate(
      ids.map((listingId) => ({
        listingId,
        action,
        ...(note !== undefined ? { note } : {}),
      })),
      {
        onSuccess: (result) => {
          const failed = result.results.filter((row) => !row.ok).length;
          if (failed > 0) {
            toast.warning(`${result.applied} applied, ${failed} failed`);
          } else {
            toast.success(`${result.applied} listing${result.applied === 1 ? "" : "s"} ${action}d`);
          }
          setSelectedIds([]);
        },
        onError: (error: unknown) =>
          toast.error(error instanceof Error ? error.message : "Batch failed"),
      },
    );
  };

  const columns: AdminTableColumnDef<AdminListingSummary>[] = [
    {
      accessorKey: "publicId",
      header: "Listing",
      enableHiding: false,
      cell: ({ row }) => (
        <div className="min-w-36">
          <span className="font-mono text-xs font-semibold">{row.original.publicId}</span>
          <p className="mt-0.5 max-w-48 truncate text-sm">{row.original.title}</p>
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-xs font-semibold capitalize",
            STATUS_BADGE[row.original.status] ?? "border-border bg-muted text-muted-foreground",
          )}
        >
          {row.original.status}
        </span>
      ),
    },
    {
      accessorKey: "riskScore",
      header: "Risk",
      cell: ({ row }) => (
        <span
          className={cn(
            "rounded-full border px-2 py-0.5 text-xs font-bold tabular-nums",
            riskBadgeClass(row.original.riskScore),
          )}
        >
          {row.original.riskScore}
        </span>
      ),
    },
    {
      accessorKey: "sellerHandle",
      header: "Seller",
      cell: ({ row }) => (
        <div className="min-w-28">
          <p className="text-sm">@{row.original.sellerHandle ?? "removed"}</p>
          {row.original.sellerKyc === "verified" ? (
            <Badge
              variant="outline"
              className="mt-0.5 border-emerald-500/40 bg-emerald-500/10 px-1.5 text-[10px] text-emerald-600 dark:text-emerald-400"
            >
              KYC
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      accessorKey: "priceCents",
      header: "Price",
      cell: ({ row }) => (
        <span className="text-sm tabular-nums">
          {formatPrice(row.original.priceCents, currency, rates)}
        </span>
      ),
    },
    {
      accessorKey: "createdAt",
      header: "Listed",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">{timeAgo(row.original.createdAt)}</span>
      ),
    },
    {
      id: "sla",
      header: "SLA",
      cell: ({ row }) => (
        <AgingBadge since={row.original.statusChangedAt ?? row.original.createdAt} />
      ),
    },
    {
      id: "assignee",
      header: "Assignee",
      cell: ({ row }) =>
        row.original.assigneeHandle ? (
          <Badge variant="outline" className="max-w-28 truncate text-[10px]">
            @{row.original.assigneeHandle}
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      id: "inspect",
      header: "",
      enableHiding: false,
      cell: ({ row }) => (
        <Button
          size="sm"
          variant={selectedId === row.original.publicId ? "default" : "outline"}
          className="h-7"
          aria-label={`Inspect ${row.original.publicId}`}
          onClick={() =>
            setSelectedId(selectedId === row.original.publicId ? null : row.original.publicId)
          }
        >
          <Eye aria-hidden="true" className="size-3.5" />
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Moderation Queue"
        description="Risk-gated queue sorted by trust score — triage from the keyboard (J/K/A/R/F/S/D), inspect side-by-side, then approve, reject with reason, spotlight, or delete in bulk."
      />

      <SavedViewsBar module="moderation" />

      {/* Status quick tabs */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {STATUS_TABS.map((tab) => {
          const active = (status ?? undefined) === tab.value;
          return (
            <Button
              key={tab.label}
              size="sm"
              variant={active ? "default" : "outline"}
              className="h-8"
              aria-pressed={active}
              onClick={() =>
                void patch({
                  status:
                    (tab.value as "pending" | "flagged" | "approved" | "rejected" | null) ?? null,
                  page: null,
                })
              }
            >
              {tab.label}
            </Button>
          );
        })}
      </div>

      {/* Keycap hints */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        {[
          ["J/K", "step"],
          ["A", "approve"],
          ["R", "reject"],
          ["F", "flag"],
          ["S", "spotlight"],
          ["D", "duplicate"],
          ["?", "help"],
        ].map(([keys, label]) => (
          <span key={keys} className="inline-flex items-center gap-1">
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold">
              {keys}
            </kbd>
            {label}
          </span>
        ))}
      </div>

      <div className={cn("grid gap-4", selectedId ? "xl:grid-cols-[minmax(0,1fr)_380px]" : "")}>
        <AdminDataTable
          ariaLabel="Moderation queue"
          columns={columns}
          data={items}
          isLoading={isPending}
          getRowId={(row) => row.publicId}
          onSelectionChange={setSelectedIds}
          onRowActivate={(rowId) => setSelectedId(rowId)}
          pinnedEndColumnId="inspect"
          bulkActions={() => (
            <>
              <Button
                size="sm"
                className="h-8"
                disabled={bulk.isPending}
                onClick={() => runBulk("approve")}
              >
                <CheckCircle2 aria-hidden="true" className="size-4" />
                Approve
              </Button>
              <Button
                size="sm"
                variant="destructive"
                className="h-8"
                onClick={() => setBulkRejectOpen(true)}
              >
                <ShieldAlert aria-hidden="true" className="size-4" />
                Reject…
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8"
                disabled={bulk.isPending}
                onClick={() => runBulk("flag")}
              >
                <Flag aria-hidden="true" className="size-4" />
                Flag
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 text-destructive hover:text-destructive"
                disabled={bulk.isPending}
                onClick={() => runBulk("delete")}
              >
                <Trash2 aria-hidden="true" className="size-4" />
                Delete
              </Button>
            </>
          )}
          search={{
            value: q ?? "",
            onChange: (value) => void patch({ q: value || null, page: null }),
            placeholder: "Search title or AD-ID…",
          }}
          facets={[
            {
              id: "minRisk",
              label: "Min risk",
              value: minRisk === null || minRisk === undefined ? undefined : String(minRisk),
              options: [
                { label: "0+", value: "0" },
                { label: "40+", value: "40" },
                { label: "60+", value: "60" },
                { label: "80+", value: "80" },
              ],
              onChange: (value) =>
                void patch({ minRisk: value ? Number(value) : null, page: null }),
            },
            {
              id: "assignee",
              label: "Assignee",
              value: assignee ?? "all",
              options: [
                { label: "Everyone", value: "all" },
                { label: "Assigned to me", value: "me" },
                { label: "Unassigned", value: "unassigned" },
              ],
              onChange: (value) =>
                void patch({
                  assignee: (value as "all" | "me" | "unassigned" | null) ?? null,
                  page: null,
                }),
            },
          ]}
          onReset={() => {
            void patch({ q: null, status: null, minRisk: null, maxRisk: null, page: null });
          }}
          serverPagination={{
            page,
            pageSize: 10,
            total: data?.total ?? 0,
            onPageChange: (next) => void patch({ page: next }),
          }}
          serverSorting={{ id: "riskScore", desc: false }}
          onServerSortingChange={(sorting) => {
            toast.info("Queue stays risk-ordered (ascending) for moderation safety");
            void sorting;
          }}
          emptyTitle="Queue is clear"
          emptyDescription="No listings match the current filters."
        />

        {selectedId ? (
          <RiskInspector
            publicId={selectedId}
            riskScore={items.find((row) => row.publicId === selectedId)?.riskScore ?? 0}
            riskReasons={items.find((row) => row.publicId === selectedId)?.riskReasons ?? []}
            insights={similarityQuery.data ?? null}
            insightsPending={similarityQuery.isPending}
            onMarkDuplicate={(canonicalId) => {
              setDuplicatePreset(canonicalId);
              setDuplicateOpen(true);
            }}
            assigneeHandle={
              items.find((row) => row.publicId === selectedId)?.assigneeHandle ?? null
            }
            assignedToUserId={
              items.find((row) => row.publicId === selectedId)?.assignedToUserId ?? null
            }
            onClose={() => setSelectedId(null)}
          />
        ) : null}
      </div>

      {/* Bulk reject dialog — TanStack Form v1 + Zod 4 + <Field> */}
      <Dialog open={bulkRejectOpen} onOpenChange={setBulkRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selectedIds.length > 1
                ? `Reject ${selectedIds.length} selected listings`
                : focused
                  ? `Reject ${focused.publicId}`
                  : "Reject listing"}
            </DialogTitle>
            <DialogDescription>
              The reason is stored as the rejection note each seller sees on their profile.
            </DialogDescription>
          </DialogHeader>
          <RejectReasonForm
            isPending={bulk.isPending || decide.isPending}
            submitLabel={selectedIds.length > 1 ? "Reject selected" : "Reject listing"}
            onSubmit={(value) => {
              if (selectedIds.length > 1) {
                runBulk("reject", value.rejectReason);
              } else if (focused) {
                runDecision(focused, "reject", value.rejectReason);
              }
              setBulkRejectOpen(false);
            }}
            onCancel={() => setBulkRejectOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Mark duplicate dialog — TanStack Form v1 + Zod 4 + <Field> */}
      <Dialog open={duplicateOpen} onOpenChange={setDuplicateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Copy aria-hidden="true" className="size-4" />
              Mark {focused?.publicId} as duplicate
            </DialogTitle>
            <DialogDescription>
              The listing is rejected with a “Duplicate of AD-####” note pointing at the canonical
              post, and the action lands in the audit stream.
            </DialogDescription>
          </DialogHeader>
          <DuplicateForm
            isPending={decide.isPending}
            presetCanonicalId={duplicatePreset}
            onSubmit={(value) => {
              if (focused) {
                runDecision(focused, "reject", `Duplicate of ${value.canonicalId.toUpperCase()}`);
              }
              setDuplicateOpen(false);
            }}
            onCancel={() => setDuplicateOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {q && items.length === 0 && !isPending ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <SearchX aria-hidden="true" className="size-4" />
          No listing matches “{q}”. Try the full AD-ID or a title fragment.
        </p>
      ) : null}
    </div>
  );
}

/** Bulk/single rejection reason form (TanStack Form v1 + Zod 4 + `<Field>`). */
export function RejectReasonForm({
  isPending,
  submitLabel,
  onSubmit,
  onCancel,
}: Readonly<{
  isPending: boolean;
  submitLabel: string;
  onSubmit: (value: { rejectReason: string }) => void;
  onCancel: () => void;
}>) {
  const form = useForm({
    defaultValues: { rejectReason: String(REJECT_PRESETS[0] ?? "") },
    validators: { onSubmit: rejectFormSchema },
    onSubmit: ({ value }) => onSubmit({ rejectReason: value.rejectReason }),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="space-y-4"
    >
      <div className="flex flex-wrap gap-1.5">
        {REJECT_PRESETS.map((preset) => (
          <Button
            key={preset}
            size="sm"
            variant={form.state.values.rejectReason === preset ? "default" : "outline"}
            className="h-7 text-xs"
            type="button"
            onClick={() => form.setFieldValue("rejectReason", preset)}
          >
            {preset}
          </Button>
        ))}
      </div>
      <form.Field name="rejectReason">
        {(field) => (
          <Field data-invalid={!field.state.meta.isValid || undefined}>
            <FieldLabel htmlFor="reject-reason">Rejection reason</FieldLabel>
            <FieldContent>
              <Input
                id="reject-reason"
                autoFocus
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="Or type a custom reason…"
                maxLength={500}
                aria-invalid={!field.state.meta.isValid || undefined}
              />
              <FieldDescription>Min 4 characters — lands in the seller's profile.</FieldDescription>
              <FieldError errors={field.state.meta.errors} />
            </FieldContent>
          </Field>
        )}
      </form.Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="destructive" disabled={isPending}>
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Mark-duplicate form (canonical AD-#### -> "Duplicate of AD-####"). */
function DuplicateForm({
  isPending,
  presetCanonicalId,
  onSubmit,
  onCancel,
}: Readonly<{
  isPending: boolean;
  /** 9C-4: prefilled canonical id from the duplicate-cluster report. */
  presetCanonicalId?: string;
  onSubmit: (value: { canonicalId: string }) => void;
  onCancel: () => void;
}>) {
  const form = useForm({
    defaultValues: { canonicalId: presetCanonicalId ?? "" },
    validators: { onSubmit: duplicateFormSchema },
    onSubmit: ({ value }) => onSubmit({ canonicalId: value.canonicalId }),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.Field name="canonicalId">
        {(field) => (
          <Field data-invalid={!field.state.meta.isValid || undefined}>
            <FieldLabel htmlFor="canonical-id">Canonical listing</FieldLabel>
            <FieldContent>
              <Input
                id="canonical-id"
                autoFocus
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="AD-4821"
                aria-invalid={!field.state.meta.isValid || undefined}
              />
              <FieldError errors={field.state.meta.errors} />
            </FieldContent>
          </Field>
        )}
      </form.Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="destructive" disabled={isPending}>
          <Trash2 aria-hidden="true" className="size-4" />
          Reject as duplicate
        </Button>
      </DialogFooter>
    </form>
  );
}
