"use client";

import { BadgeCheck, LogOut, Package, Plus, Settings, Star } from "lucide-react";
/**
 * Profile workspace: bento header (avatar, KYC, trust, quick actions) plus
 * the My Listings / Saved Items / Messages tabs (URL-synced `?tab=` via
 * strict nuqs state).
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MessagesTab } from "@/components/account/messages-tab";
import { MyListingsTab } from "@/components/account/my-listings-tab";
import { SavedItemsTab } from "@/components/account/saved-items-tab";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMe } from "@/hooks/api/me";
import { useSession } from "@/hooks/use-session";
import { authClient } from "@/lib/auth-client";
import { useProfileTab } from "@/lib/explore-url-state";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ProfileView() {
  const router = useRouter();
  const [tab, setTab] = useProfileTab();
  const { data: me } = useMe();
  const { user } = useSession();
  const profile = me ?? user;

  const signOut = async () => {
    await authClient.signOut();
    toast.success("Signed out");
    router.push("/explore");
    router.refresh();
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
      {/* Bento header */}
      <div className="nebula-gradient nebula-stars flex flex-col gap-5 rounded-2xl border border-border/40 p-6 md:flex-row md:items-center md:justify-between md:p-8">
        <div className="flex items-center gap-4">
          <Avatar className="size-16 border border-white/20">
            <AvatarFallback
              className={`${profile?.avatarBg ?? "bg-[#4F46E5]"} font-display text-lg font-bold text-white`}
            >
              {initials(profile?.name ?? "You")}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col gap-1">
            <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-white">
              {profile?.name ?? "Your profile"}
              {me?.kycStatus === "verified" ? (
                <BadgeCheck aria-label="KYC verified" className="size-5 text-emerald-400" />
              ) : null}
            </h1>
            <p className="text-xs text-white/60">@{profile?.handle ?? "handle"}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/80">
              <Badge variant="outline" className="border-white/20 bg-white/5 text-white">
                Trust {me?.trustScore ?? user?.trustScore ?? "--"}%
              </Badge>
              <Badge variant="outline" className="border-white/20 bg-white/5 text-white">
                <Star aria-hidden="true" className="size-3 fill-amber-400 text-amber-400" />
                {me?.rating ?? "—"} ({me?.reviewsCount ?? 0})
              </Badge>
              {me?.locationCity ? <span className="text-white/60">{me.locationCity}</span> : null}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="border-white/20 bg-white/5 text-white hover:bg-white/10"
          >
            <Link href="/settings">
              <Settings aria-hidden="true" className="size-3.5" />
              Settings
            </Link>
          </Button>
          <Button asChild size="sm" className="royal-gradient border-0 text-primary-foreground">
            <Link href="/post">
              <Plus aria-hidden="true" className="size-3.5" />
              Post Ad
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void signOut()}
            className="text-white/70 hover:bg-white/10 hover:text-white"
          >
            <LogOut aria-hidden="true" className="size-3.5" />
            Sign Out
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(next) => setTab(next as "listings" | "saved" | "messages")}>
        <TabsList className="grid w-full grid-cols-3 sm:w-auto">
          <TabsTrigger value="listings">
            <Package aria-hidden="true" className="size-3.5" />
            My Listings
          </TabsTrigger>
          <TabsTrigger value="saved">Saved Items</TabsTrigger>
          <TabsTrigger value="messages">Messages</TabsTrigger>
        </TabsList>
        <TabsContent value="listings" className={cn("mt-4")}>
          <MyListingsTab />
        </TabsContent>
        <TabsContent value="saved" className="mt-4">
          <SavedItemsTab />
        </TabsContent>
        <TabsContent value="messages" className="mt-4">
          <MessagesTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
