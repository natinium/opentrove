"use client";

import {
  Bookmark,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Settings,
  ShieldCheck,
  UserRound,
} from "lucide-react";
/**
 * Signed-in avatar dropdown. The Admin Ops link is rendered for staff only
 * (`admin` or `moderator`) — RBAC enforced by role, not hidden by CSS.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";
import { initials } from "@/lib/format";

export interface AvatarMenuUser {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarBg: string;
  handle: string;
}

const isStaff = (role: string): boolean => role === "admin" || role === "moderator";

export function UserAvatarMenu({ user }: Readonly<{ user: AvatarMenuUser }>) {
  const router = useRouter();

  const signOut = async () => {
    await authClient.signOut();
    toast.success("Signed out");
    router.push("/explore");
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Open account menu" className="rounded-full">
          <Avatar className="size-8 border border-border">
            <AvatarFallback
              className={`${user.avatarBg} font-display text-xs font-bold text-white`}
            >
              {initials(user.name)}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col">
          <span className="font-display text-sm font-semibold">{user.name}</span>
          <span className="text-xs font-normal text-muted-foreground">@{user.handle}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <UserRound aria-hidden="true" className="size-4" /> My Profile &amp; Ads
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/profile?tab=saved">
            <Bookmark aria-hidden="true" className="size-4" /> Saved Items
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/profile?tab=messages">
            <MessageSquare aria-hidden="true" className="size-4" /> Messages
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings aria-hidden="true" className="size-4" /> App &amp; API Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/brand">
            <LayoutDashboard aria-hidden="true" className="size-4" /> Brand Kit
          </Link>
        </DropdownMenuItem>
        {isStaff(user.role) ? (
          <DropdownMenuItem asChild>
            <Link href="/admin" className="text-primary">
              <ShieldCheck aria-hidden="true" className="size-4" /> Admin Ops (/admin)
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut aria-hidden="true" className="size-4" /> Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
