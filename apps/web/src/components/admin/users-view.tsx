"use client";

import type { AdminUserInvestigation, KycStatus, UserProfileRecord } from "@opentrove/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  BadgeCheck,
  Ban,
  Copy,
  KeyRound,
  MonitorSmartphone,
  RotateCcw,
  ScrollText,
  ShieldOff,
  Star,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
/**
 * `/admin/users` — Users, KYC & RBAC Management (v2, Phase 9B): strict nuqs
 * URL state (`?q=&role=&kyc=&banned=&page=&perPage=&sort=`), SQL facet
 * counts, row-keyboard navigation, and the **User Investigation Drawer**
 * (`DataTableSheet`) — profile, trust, listings summary, abuse reports,
 * audit trail, live sessions (1-click revoke) and API-key metadata, plus
 * Verify/Revoke KYC, Change Role, Ban/Restore. Self-demotion and self-ban
 * are blocked both here and server-side.
 */
import type { AdminTableColumnDef } from "@/components/admin/admin-data-table";
import { AdminDataTable } from "@/components/admin/admin-data-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { DataTableSheet } from "@/components/admin/data-table-sheet";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useAdminUsers, useInvalidateAdmin } from "@/hooks/api/admin";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api-client";
import { memberSince, timeAgo } from "@/lib/format";
import { useAdminTableState, usersTableParsers } from "@/lib/table-url-state";

/** Dialog state: null = closed. */
type UserDialog =
  { kind: "ban"; user: UserProfileRecord } | { kind: "role"; user: UserProfileRecord } | null;

const banFormSchema = z.object({
  banReason: z.string().trim().min(4, "Give a reason (min 4 chars)").max(500),
  banDays: z.string().trim().max(4),
  unlistListings: z.boolean(),
});

const roleFormSchema = z.object({
  role: z.enum(["user", "moderator", "admin"]),
});

/** Refocus the underlying table row after the drawer closes. */
function refocusRow(rowId: string | null) {
  if (!rowId) return;
  const row = document.querySelector<HTMLElement>(`tr[data-row-id="${rowId}"]`);
  row?.focus();
}

export function UsersView() {
  const [tableState, patch] = useAdminTableState(usersTableParsers);
  const { q, role, kyc, banned, page, perPage, sort } = tableState;
  const [dialog, setDialog] = useState<UserDialog>(null);
  const [activeUserId, setActiveUserId] = useState<string | null>(null);

  const { user: me } = useSession();
  const { data, isPending } = useAdminUsers({
    q: q || undefined,
    role: role ?? undefined,
    kycStatus: kyc ?? undefined,
    banned: banned ?? undefined,
    page,
    pageSize: perPage,
  });
  const invalidate = useInvalidateAdmin();

  // The investigation payload refreshes whenever the drawer target changes
  // or a governance action invalidates the admin cache.
  const investigation = useQuery({
    queryKey: ["admin", "user-investigation", activeUserId],
    queryFn: () => api.admin.getUser(activeUserId as string),
    enabled: activeUserId !== null,
  });

  const items = data?.items ?? [];
  const activeIndex = useMemo(
    () => items.findIndex((row) => row.id === activeUserId),
    [items, activeUserId],
  );
  const activeUser =
    investigation.data?.user ?? (activeIndex >= 0 ? items[activeIndex] : undefined);

  // Keep the URL page bounded when filters shrink the result set.
  useEffect(() => {
    if (!isPending && items.length === 0 && page > 1) {
      void patch({ page: 1 });
    }
  }, [isPending, items.length, page, patch]);

  const stepUser = (direction: 1 | -1) => {
    if (items.length === 0) return;
    const next = Math.max(0, Math.min(items.length - 1, activeIndex + direction));
    setActiveUserId(items[next]?.id ?? null);
  };

  const closeSheet = () => {
    refocusRow(activeUserId);
    setActiveUserId(null);
  };

  const kycMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: KycStatus }) =>
      api.admin.verifyKyc(id, status),
    onSuccess: (result, variables) => {
      toast.success(
        `@${result.user.handle} KYC ${variables.status === "verified" ? "verified" : variables.status}`,
      );
      invalidate([
        ["admin", "users"],
        ["admin", "overview"],
      ]);
      if (activeUserId) void investigation.refetch();
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "KYC update failed"),
  });

  const banMutation = useMutation({
    mutationFn: ({
      id,
      reason,
      days,
      unlist,
    }: {
      id: string;
      reason: string;
      days?: number;
      unlist?: boolean;
    }) =>
      days !== undefined
        ? api.admin.banUser(id, {
            banReason: reason,
            banExpiresInDays: days,
            ...(unlist ? { unlistListings: true } : {}),
          })
        : api.admin.banUser(id, {
            banReason: reason,
            ...(unlist ? { unlistListings: true } : {}),
          }),
    onSuccess: (result) => {
      toast.success(
        result.banned
          ? `@${result.user.handle} suspended${(result.unlistedCount ?? 0) > 0 ? ` — ${result.unlistedCount} listings unlisted` : ""}`
          : `@${result.user.handle} restored`,
      );
      invalidate([["admin", "users"]]);
      if (activeUserId) void investigation.refetch();
    },
    onError: (error: unknown) => toast.error(error instanceof Error ? error.message : "Ban failed"),
  });

  const unbanMutation = useMutation({
    mutationFn: (id: string) => api.admin.banUser(id),
    onSuccess: (result) => {
      toast.success(`@${result.user.handle} restored`);
      invalidate([["admin", "users"]]);
      if (activeUserId) void investigation.refetch();
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Restore failed"),
  });

  const roleMutation = useMutation({
    mutationFn: ({ id, value }: { id: string; value: "user" | "moderator" | "admin" }) =>
      api.admin.updateUser(id, { role: value }),
    onSuccess: (result) => {
      toast.success(`@${result.user.handle} is now ${result.user.role}`);
      invalidate([["admin", "users"]]);
      if (activeUserId) void investigation.refetch();
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Role change failed"),
  });

  const sessionRevokeMutation = useMutation({
    mutationFn: ({ id, sessionId }: { id: string; sessionId: string }) =>
      api.admin.revokeUserSession(id, sessionId),
    onSuccess: (result) => {
      toast.success(`Session revoked for @${result.user.handle}`);
      void investigation.refetch();
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Session revoke failed"),
  });

  const columns: AdminTableColumnDef<UserProfileRecord>[] = [
    {
      accessorKey: "name",
      header: "Member",
      enableHiding: false,
      cell: ({ row }) => (
        <div className="min-w-40">
          <p className="text-sm font-medium">{row.original.name}</p>
          <p className="text-xs text-muted-foreground">@{row.original.handle}</p>
          <p className="text-[11px] text-muted-foreground">{row.original.email}</p>
        </div>
      ),
    },
    {
      accessorKey: "locationCity",
      header: "City",
      cell: ({ row }) => <span className="text-sm">{row.original.locationCity ?? "—"}</span>,
    },
    {
      accessorKey: "role",
      header: "Role",
      cell: ({ row }) => (
        <Badge
          variant={row.original.role === "user" ? "outline" : "secondary"}
          className="capitalize"
        >
          {row.original.role}
        </Badge>
      ),
    },
    {
      accessorKey: "kycStatus",
      header: "KYC",
      cell: ({ row }) => (
        <Badge
          variant="outline"
          className={
            row.original.kycStatus === "verified"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : undefined
          }
        >
          {row.original.kycStatus}
        </Badge>
      ),
    },
    {
      accessorKey: "trustScore",
      header: "Trust",
      cell: ({ row }) => (
        <span className="text-sm font-semibold tabular-nums">{row.original.trustScore}</span>
      ),
    },
    {
      accessorKey: "banned",
      header: "Status",
      cell: ({ row }) =>
        row.original.banned ? (
          <Badge variant="destructive">Suspended</Badge>
        ) : (
          <Badge
            variant="outline"
            className="border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          >
            Active
          </Badge>
        ),
    },
    {
      accessorKey: "createdAt",
      header: "Joined",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">{memberSince(row.original.createdAt)}</span>
      ),
    },
    {
      id: "actions",
      header: "",
      enableHiding: false,
      cell: ({ row }) => {
        const target = row.original;
        const isSelf = me?.id === target.id;
        return (
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => setActiveUserId(target.id)}
            >
              Inspect
            </Button>
            {target.banned ? (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                disabled={unbanMutation.isPending}
                aria-label={`Restore @${target.handle}`}
                onClick={() => unbanMutation.mutate(target.id)}
              >
                <RotateCcw aria-hidden="true" className="size-3.5" />
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-destructive hover:text-destructive"
                disabled={isSelf}
                title={isSelf ? "You cannot ban yourself" : undefined}
                aria-label={`Suspend @${target.handle}`}
                onClick={() => setDialog({ kind: "ban", user: target })}
              >
                <Ban aria-hidden="true" className="size-3.5" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const facetCounts = data?.facets;

  return (
    <div>
      <AdminPageHeader
        title="Users & KYC"
        description="Search members by name, handle, email, or city — open the investigation drawer for trust, sessions, and audit context, then verify identities, suspend bad actors, and manage roles."
      />

      <AdminDataTable
        ariaLabel="Users directory"
        columns={columns}
        data={items}
        isLoading={isPending}
        getRowId={(row) => row.id}
        onRowActivate={(rowId) => setActiveUserId(rowId)}
        pinnedEndColumnId="actions"
        search={{
          value: q ?? "",
          onChange: (value) => {
            void patch({ q: value || null, page: null });
          },
          placeholder: "Search name, handle, email…",
        }}
        facets={[
          {
            id: "role",
            label: "Role",
            value: role ?? undefined,
            options: [
              { label: "User", value: "user" },
              { label: "Moderator", value: "moderator" },
              { label: "Admin", value: "admin" },
            ],
            counts: facetCounts?.role,
            onChange: (value) => {
              void patch({
                role: (value as "user" | "moderator" | "admin" | null) ?? null,
                page: null,
              });
            },
          },
          {
            id: "kyc",
            label: "KYC",
            value: kyc ?? undefined,
            options: [
              { label: "Verified", value: "verified" },
              { label: "Pending", value: "pending" },
              { label: "Unverified", value: "unverified" },
            ],
            counts: facetCounts?.kyc,
            onChange: (value) => {
              void patch({ kyc: (value as KycStatus | null) ?? null, page: null });
            },
          },
          {
            id: "banned",
            label: "Status",
            value:
              banned === null || banned === undefined ? undefined : banned ? "banned" : "active",
            options: [
              { label: "Active", value: "active" },
              { label: "Suspended", value: "banned" },
            ],
            counts: facetCounts?.banned,
            onChange: (value) => {
              void patch({ banned: value ? value === "banned" : null, page: null });
            },
          },
        ]}
        onReset={() => {
          void patch({ q: null, role: null, kyc: null, banned: null, page: null });
        }}
        serverPagination={{
          page,
          pageSize: perPage,
          total: data?.total ?? 0,
          onPageChange: (next) => void patch({ page: next }),
          onPageSizeChange: (size) => void patch({ perPage: size, page: null }),
        }}
        emptyTitle="No members found"
        emptyDescription="Try a different search or filter."
      />

      {/* User Investigation Drawer */}
      <DataTableSheet
        open={activeUserId !== null}
        onOpenChange={(open) => {
          if (!open) closeSheet();
        }}
        rowId={activeUserId}
        onStep={stepUser}
        hasPrev={activeIndex > 0 || page > 1}
        hasNext={activeIndex < items.length - 1}
        title={activeUser ? activeUser.name : "Member"}
        description={activeUser ? `@${activeUser.handle} · ${activeUser.email}` : undefined}
        ariaLabel="User investigation drawer"
      >
        {investigation.isPending ? (
          <p className="text-sm text-muted-foreground">Loading investigation…</p>
        ) : investigation.isError ? (
          <p className="text-sm text-destructive">
            Could not load the investigation payload. Try again.
          </p>
        ) : investigation.data ? (
          <InvestigationDrawer
            data={investigation.data}
            isSelf={me?.id === investigation.data.user.id}
            onKyc={(status) => kycMutation.mutate({ id: investigation.data.user.id, status })}
            onRole={() => setDialog({ kind: "role", user: investigation.data.user })}
            onBan={() => setDialog({ kind: "ban", user: investigation.data.user })}
            onRestore={() => unbanMutation.mutate(investigation.data.user.id)}
            onRevokeSession={(sessionId) =>
              sessionRevokeMutation.mutate({
                id: investigation.data.user.id,
                sessionId,
              })
            }
            kycPending={kycMutation.isPending}
          />
        ) : null}
      </DataTableSheet>

      {/* Ban dialog — TanStack Form v1 + Zod 4 + <Field> anatomy */}
      <Dialog open={dialog?.kind === "ban"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ban aria-hidden="true" className="size-4 text-destructive" />
              Suspend @{dialog?.user.handle}
            </DialogTitle>
            <DialogDescription>
              Suspended members cannot sign in or post listings. Leave the window empty for a
              permanent ban.
            </DialogDescription>
          </DialogHeader>
          {dialog?.kind === "ban" ? (
            <BanUserForm
              user={dialog.user}
              isPending={banMutation.isPending}
              onSubmit={(value) => {
                banMutation.mutate({
                  id: dialog.user.id,
                  reason: value.banReason,
                  days: value.banDays ? Number(value.banDays) : undefined,
                  unlist: value.unlistListings,
                });
                setDialog(null);
              }}
              onCancel={() => setDialog(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Role dialog — TanStack Form v1 + Zod 4 + <Field> anatomy */}
      <Dialog open={dialog?.kind === "role"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change role for @{dialog?.user.handle}</DialogTitle>
            <DialogDescription>
              Moderators can work the moderation queue; admins get the full control plane.
            </DialogDescription>
          </DialogHeader>
          {dialog?.kind === "role" ? (
            <RoleForm
              user={dialog.user}
              isPending={roleMutation.isPending}
              onSubmit={(value) => {
                roleMutation.mutate({ id: dialog.user.id, value: value.role });
                setDialog(null);
              }}
              onCancel={() => setDialog(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Ban suspension form (TanStack Form v1 + Zod 4 + shadcn `<Field>`). */
function BanUserForm({
  user,
  isPending,
  onSubmit,
  onCancel,
}: Readonly<{
  user: UserProfileRecord;
  isPending: boolean;
  onSubmit: (value: { banReason: string; banDays: string; unlistListings: boolean }) => void;
  onCancel: () => void;
}>) {
  // 9C-7: the dialog shows the ban's blast radius — the member's live
  // listings — and offers an optional auto-unlist.
  const investigation = useQuery({
    queryKey: ["admin", "user-investigation", user.id, "ban-impact"],
    queryFn: () => api.admin.getUser(user.id),
    staleTime: 30_000,
  });
  const activeListings = investigation.data?.listingsSummary.counts.approved ?? 0;

  const form = useForm({
    defaultValues: { banReason: "", banDays: "", unlistListings: false },
    validators: { onSubmit: banFormSchema },
    onSubmit: ({ value }) =>
      onSubmit({
        banReason: value.banReason,
        banDays: value.banDays,
        unlistListings: value.unlistListings === true,
      }),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.Field name="banReason">
        {(field) => (
          <Field data-invalid={!field.state.meta.isValid || undefined}>
            <FieldLabel htmlFor="ban-reason">Reason</FieldLabel>
            <FieldContent>
              <Input
                id="ban-reason"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="e.g. Repeat off-platform scam attempts"
                maxLength={500}
                aria-invalid={!field.state.meta.isValid || undefined}
              />
              <FieldDescription>Shown to the member in their suspension notice.</FieldDescription>
              <FieldError errors={field.state.meta.errors} />
            </FieldContent>
          </Field>
        )}
      </form.Field>
      <form.Field name="banDays">
        {(field) => (
          <Field data-invalid={!field.state.meta.isValid || undefined}>
            <FieldLabel htmlFor="ban-days">Expiry (days, optional)</FieldLabel>
            <FieldContent>
              <Input
                id="ban-days"
                name={field.name}
                type="number"
                min={1}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="Permanent"
                aria-invalid={!field.state.meta.isValid || undefined}
              />
              <FieldError errors={field.state.meta.errors} />
            </FieldContent>
          </Field>
        )}
      </form.Field>
      {/* 9C-7 blast radius + optional auto-unlist */}
      <div className="rounded-xl border border-border p-3" data-testid="ban-impact">
        {investigation.isPending ? (
          <Skeleton className="h-4 w-48" />
        ) : (
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">
              {activeListings} active listing
              {activeListings === 1 ? "" : "s"}
            </span>{" "}
            currently live from this member.
          </p>
        )}
        <form.Field name="unlistListings">
          {(field) => (
            <span className="mt-2 flex items-center gap-2 text-sm">
              <Switch
                checked={field.state.value === true}
                onCheckedChange={(checked) => field.handleChange(checked === true)}
                aria-label="Unlist active listings on suspension"
                disabled={activeListings === 0}
              />
              Also unlist their active listings (approved → paused)
            </span>
          )}
        </form.Field>
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="destructive" disabled={isPending}>
          Confirm Suspension
        </Button>
      </DialogFooter>
      <span className="sr-only">Suspension form for @{user.handle}</span>
    </form>
  );
}

/** Role change form (TanStack Form v1 + Zod 4 + shadcn `<Field>`). */
function RoleForm({
  user,
  isPending,
  onSubmit,
  onCancel,
}: Readonly<{
  user: UserProfileRecord;
  isPending: boolean;
  onSubmit: (value: { role: "user" | "moderator" | "admin" }) => void;
  onCancel: () => void;
}>) {
  const form = useForm({
    defaultValues: { role: (user.role as "user" | "moderator" | "admin") ?? "user" },
    validators: { onSubmit: roleFormSchema },
    onSubmit: ({ value }) => onSubmit({ role: value.role }),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.Field name="role">
        {(field) => (
          <Field data-invalid={!field.state.meta.isValid || undefined}>
            <FieldLabel htmlFor="next-role">Role</FieldLabel>
            <Select
              value={field.state.value}
              onValueChange={(value) => field.handleChange(value as "user" | "moderator" | "admin")}
            >
              <SelectTrigger
                id="next-role"
                className="mt-1.5"
                aria-invalid={!field.state.meta.isValid || undefined}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="user">User</SelectItem>
                <SelectItem value="moderator">Moderator</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
            <FieldError errors={field.state.meta.errors} />
          </Field>
        )}
      </form.Field>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          Save role
        </Button>
      </DialogFooter>
      <span className="sr-only">Role form for @{user.handle}</span>
    </form>
  );
}

/** The investigation drawer body (payload from `admin.getUser`). */
function InvestigationDrawer({
  data,
  isSelf,
  onKyc,
  onRole,
  onBan,
  onRestore,
  onRevokeSession,
  kycPending,
}: Readonly<{
  data: AdminUserInvestigation;
  isSelf: boolean;
  onKyc: (status: KycStatus) => void;
  onRole: () => void;
  onBan: () => void;
  onRestore: () => void;
  onRevokeSession: (sessionId: string) => void;
  kycPending: boolean;
}>) {
  const { user, listingsSummary, reportsSummary, auditLogs, sessions, apiKeys } = data;

  const copyMemberId = () => {
    void navigator.clipboard.writeText(user.id);
    toast.success("Member id copied");
  };

  return (
    <div className="space-y-4 text-sm">
      {/* Profile + one-click governance actions */}
      <div className="space-y-3 rounded-xl border border-border/60 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-medium">
              Trust {user.trustScore}
              <Star
                aria-hidden="true"
                className="ml-2 inline size-3.5 fill-amber-400 text-amber-400"
              />
              {user.rating} ({user.reviewsCount})
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {user.locationCity ?? "No city"} · joined {memberSince(user.createdAt)}
            </p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Copy member id" onClick={copyMemberId}>
            <Copy aria-hidden="true" className="size-3.5" />
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={kycPending || isSelf}
            onClick={() => onKyc(user.kycStatus === "verified" ? "unverified" : "verified")}
          >
            <BadgeCheck aria-hidden="true" className="size-3.5" />
            {user.kycStatus === "verified" ? "Revoke KYC" : "Verify KYC"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={isSelf}
            onClick={onRole}
          >
            <KeyRound aria-hidden="true" className="size-3.5" />
            Change Role
          </Button>
          {user.banned ? (
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onRestore}>
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Restore
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs text-destructive hover:text-destructive"
              disabled={isSelf}
              onClick={onBan}
            >
              <Ban aria-hidden="true" className="size-3.5" />
              Ban
            </Button>
          )}
        </div>
        {user.banned && user.banReason ? (
          <p className="rounded-lg bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
            Ban reason: {user.banReason}
          </p>
        ) : null}
      </div>

      {/* Listings summary */}
      <section aria-label="Listings summary" className="rounded-xl border border-border/60 p-3">
        <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Listings ({listingsSummary.total})
        </p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {Object.entries(listingsSummary.counts).map(([status, count]) => (
            <Badge key={status} variant="outline" className="capitalize text-[10px]">
              {status}: {count}
            </Badge>
          ))}
          {listingsSummary.total === 0 ? (
            <span className="text-xs text-muted-foreground">No listings yet</span>
          ) : null}
        </div>
        <ul className="space-y-1 text-xs">
          {listingsSummary.recent.map((row) => (
            <li key={row.publicId} className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold">{row.publicId}</span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{row.title}</span>
              <span className="capitalize">{row.status}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Reports summary */}
      <section aria-label="Reports summary" className="rounded-xl border border-border/60 p-3">
        <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Reports ({reportsSummary.total})
        </p>
        <ul className="space-y-1 text-xs">
          {reportsSummary.recent.map((row) => (
            <li key={row.publicId} className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold">{row.publicId}</span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {row.reason} → {row.listingPublicId}
              </span>
              <span className="capitalize">
                {row.severity} · {row.status}
              </span>
            </li>
          ))}
          {reportsSummary.total === 0 ? (
            <li className="text-muted-foreground">No reports target this member</li>
          ) : null}
        </ul>
      </section>

      {/* Audit trail */}
      <section aria-label="Audit trail" className="rounded-xl border border-border/60 p-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <ScrollText aria-hidden="true" className="size-3.5" />
          Audit trail
        </p>
        <ul className="space-y-1 text-xs">
          {auditLogs.map((row) => (
            <li key={row.publicId} className="flex items-start justify-between gap-2">
              <span className="min-w-0 flex-1 text-muted-foreground">{row.summary}</span>
              <span className="shrink-0 text-muted-foreground/70">{timeAgo(row.createdAt)}</span>
            </li>
          ))}
          {auditLogs.length === 0 ? <li className="text-muted-foreground">No entries</li> : null}
        </ul>
      </section>

      {/* Active sessions */}
      <section aria-label="Active sessions" className="rounded-xl border border-border/60 p-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <MonitorSmartphone aria-hidden="true" className="size-3.5" />
          Sessions ({sessions.length})
        </p>
        <ul className="space-y-2 text-xs">
          {sessions.map((row) => (
            <li key={row.id} className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate">{row.userAgent ?? "Unknown client"}</p>
                <p className="text-muted-foreground">
                  {row.ipAddress ?? "no ip"} · expires {timeAgo(row.expiresAt)} ·{" "}
                  {timeAgo(row.createdAt)}
                  {row.impersonatedBy ? " · impersonated" : ""}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Revoke session from ${row.userAgent ?? "unknown client"}`}
                disabled={isSelf}
                title={isSelf ? "You cannot revoke your own current session" : undefined}
                onClick={() => onRevokeSession(row.id)}
              >
                <ShieldOff aria-hidden="true" className="size-3.5 text-destructive" />
              </Button>
            </li>
          ))}
          {sessions.length === 0 ? (
            <li className="text-muted-foreground">No active sessions</li>
          ) : null}
        </ul>
      </section>

      {/* API keys (metadata only — never hashes) */}
      <section aria-label="API keys" className="rounded-xl border border-border/60 p-3">
        <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          API keys ({apiKeys.length})
        </p>
        <ul className="space-y-1 text-xs">
          {apiKeys.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-2">
              <span className="min-w-0 flex-1 truncate">
                {row.name ?? "Unnamed key"}{" "}
                <span className="font-mono text-muted-foreground">
                  {row.prefix ?? ""}
                  {row.start ?? "…"}
                </span>
              </span>
              <span className={row.enabled ? "text-emerald-500" : "text-muted-foreground"}>
                {row.enabled ? "enabled" : "disabled"} ·{" "}
                {row.lastRequest ? `used ${timeAgo(row.lastRequest)}` : "never used"}
              </span>
            </li>
          ))}
          {apiKeys.length === 0 ? <li className="text-muted-foreground">No API keys</li> : null}
        </ul>
      </section>
    </div>
  );
}
