"use client";

import type { KycStatus, UserProfileRecord } from "@opentrove/client";
import { useMutation } from "@tanstack/react-query";
import { BadgeCheck, Ban, KeyRound, RotateCcw, ShieldOff } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
/**
 * `/admin/users` — Users, KYC & RBAC Management: the searchable staff
 * directory with KYC verify/revoke, ban/restore (reason + optional
 * window), role changes, and session revocation. Self-demotion and
 * self-ban are blocked both here and server-side.
 */
import type { AdminTableColumnDef } from "@/components/admin/admin-data-table";
import { AdminDataTable } from "@/components/admin/admin-data-table";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAdminUsers, useInvalidateAdmin } from "@/hooks/api/admin";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api-client";
import { memberSince } from "@/lib/format";

/** Dialog state: null = closed. */
type UserDialog =
  { kind: "ban"; user: UserProfileRecord } | { kind: "role"; user: UserProfileRecord } | null;

export function UsersView() {
  const [q, setQ] = useState("");
  const [role, setRole] = useState<"user" | "moderator" | "admin" | undefined>(undefined);
  const [kycStatus, setKycStatus] = useState<KycStatus | undefined>(undefined);
  const [banned, setBanned] = useState<boolean | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<UserDialog>(null);
  const [banReason, setBanReason] = useState("");
  const [banDays, setBanDays] = useState("");
  const [nextRole, setNextRole] = useState<"user" | "moderator" | "admin">("user");

  const { user: me } = useSession();
  const { data, isPending } = useAdminUsers({
    q: q || undefined,
    role,
    kycStatus,
    banned,
    page,
    pageSize: 10,
  });
  const invalidate = useInvalidateAdmin();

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
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "KYC update failed"),
  });

  const banMutation = useMutation({
    mutationFn: ({ id, reason, days }: { id: string; reason: string; days?: number }) =>
      days !== undefined
        ? api.admin.banUser(id, { banReason: reason, banExpiresInDays: days })
        : api.admin.banUser(id, { banReason: reason }),
    onSuccess: (result) => {
      toast.success(
        result.banned ? `@${result.user.handle} suspended` : `@${result.user.handle} restored`,
      );
      invalidate([["admin", "users"]]);
    },
    onError: (error: unknown) => toast.error(error instanceof Error ? error.message : "Ban failed"),
  });

  const unbanMutation = useMutation({
    mutationFn: (id: string) => api.admin.banUser(id),
    onSuccess: (result) => {
      toast.success(`@${result.user.handle} restored`);
      invalidate([["admin", "users"]]);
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
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Role change failed"),
  });

  const sessionsMutation = useMutation({
    mutationFn: (id: string) => api.admin.revokeUserSessions(id),
    onSuccess: (result) => {
      toast.success(`Revoked ${result.revoked} session(s) for @${result.user.handle}`);
    },
    onError: (error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Revoke failed"),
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
        <div className="flex items-center gap-1.5">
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
          <Button
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label={`Toggle KYC for @${row.original.handle}`}
            disabled={kycMutation.isPending}
            onClick={() =>
              kycMutation.mutate({
                id: row.original.id,
                status: row.original.kycStatus === "verified" ? "unverified" : "verified",
              })
            }
          >
            {row.original.kycStatus === "verified" ? (
              <RotateCcw aria-hidden="true" className="size-3" />
            ) : (
              <BadgeCheck aria-hidden="true" className="size-3.5 text-emerald-500" />
            )}
          </Button>
        </div>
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
            {target.banned ? (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                disabled={unbanMutation.isPending}
                onClick={() => unbanMutation.mutate(target.id)}
              >
                <RotateCcw aria-hidden="true" className="size-3.5" />
                Restore
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-destructive hover:text-destructive"
                disabled={isSelf}
                title={isSelf ? "You cannot ban yourself" : undefined}
                onClick={() => {
                  setBanReason("");
                  setBanDays("");
                  setDialog({ kind: "ban", user: target });
                }}
              >
                <Ban aria-hidden="true" className="size-3.5" />
                Suspend…
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              disabled={isSelf}
              title={isSelf ? "You cannot change your own role" : undefined}
              onClick={() => {
                setNextRole(
                  target.role === "user" ? "user" : (target.role as "user" | "moderator" | "admin"),
                );
                setDialog({ kind: "role", user: target });
              }}
            >
              <KeyRound aria-hidden="true" className="size-3.5" />
              Role…
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              disabled={sessionsMutation.isPending}
              aria-label={`Revoke sessions for @${target.handle}`}
              onClick={() => sessionsMutation.mutate(target.id)}
            >
              <ShieldOff aria-hidden="true" className="size-3.5" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Users & KYC"
        description="Search members by name, handle, email, or city — verify identities, suspend bad actors, manage roles, and revoke sessions."
      />

      <AdminDataTable
        ariaLabel="Users directory"
        columns={columns}
        data={data?.items ?? []}
        isLoading={isPending}
        search={{
          value: q,
          onChange: (value) => {
            setQ(value);
            setPage(1);
          },
          placeholder: "Search name, handle, email…",
        }}
        facets={[
          {
            id: "role",
            label: "Role",
            value: role,
            options: [
              { label: "User", value: "user" },
              { label: "Moderator", value: "moderator" },
              { label: "Admin", value: "admin" },
            ],
            onChange: (value) => {
              setRole(value as "user" | "moderator" | "admin" | undefined);
              setPage(1);
            },
          },
          {
            id: "kyc",
            label: "KYC",
            value: kycStatus,
            options: [
              { label: "Verified", value: "verified" },
              { label: "Pending", value: "pending" },
              { label: "Unverified", value: "unverified" },
            ],
            onChange: (value) => {
              setKycStatus(value as KycStatus | undefined);
              setPage(1);
            },
          },
          {
            id: "status",
            label: "Status",
            value: banned === undefined ? undefined : banned ? "banned" : "active",
            options: [
              { label: "Active", value: "active" },
              { label: "Suspended", value: "banned" },
            ],
            onChange: (value) => {
              setBanned(value === undefined ? undefined : value === "banned");
              setPage(1);
            },
          },
        ]}
        onReset={() => {
          setQ("");
          setRole(undefined);
          setKycStatus(undefined);
          setBanned(undefined);
          setPage(1);
        }}
        serverPagination={{
          page,
          pageSize: 10,
          total: data?.total ?? 0,
          onPageChange: setPage,
        }}
        emptyTitle="No members found"
        emptyDescription="Try a different search or filter."
      />

      {/* Ban dialog */}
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
          <div className="space-y-3">
            <div>
              <Label htmlFor="ban-reason">Reason</Label>
              <Input
                id="ban-reason"
                value={banReason}
                onChange={(event) => setBanReason(event.target.value)}
                placeholder="e.g. Repeat off-platform scam attempts"
                maxLength={500}
              />
            </div>
            <div>
              <Label htmlFor="ban-days">Expiry (days, optional)</Label>
              <Input
                id="ban-days"
                type="number"
                min={1}
                value={banDays}
                onChange={(event) => setBanDays(event.target.value)}
                placeholder="Permanent"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={banReason.trim().length < 4 || banMutation.isPending}
              onClick={() => {
                if (dialog?.kind !== "ban") return;
                banMutation.mutate({
                  id: dialog.user.id,
                  reason: banReason.trim(),
                  days: banDays ? Number(banDays) : undefined,
                });
                setDialog(null);
              }}
            >
              Confirm Suspension
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Role dialog */}
      <Dialog open={dialog?.kind === "role"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change role for @{dialog?.user.handle}</DialogTitle>
            <DialogDescription>
              Moderators can work the moderation queue; admins get the full control plane.
            </DialogDescription>
          </DialogHeader>
          <div>
            <Label htmlFor="next-role">Role</Label>
            <Select
              value={nextRole}
              onValueChange={(value) => setNextRole(value as typeof nextRole)}
            >
              <SelectTrigger id="next-role" className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="user">User</SelectItem>
                <SelectItem value="moderator">Moderator</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              disabled={roleMutation.isPending}
              onClick={() => {
                if (dialog?.kind !== "role") return;
                roleMutation.mutate({ id: dialog.user.id, value: nextRole });
                setDialog(null);
              }}
            >
              Save role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
