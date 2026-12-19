"use client";

import type { ListingSellerView } from "@opentrove/client";
import { ArrowUpRight, BadgeCheck, Star } from "lucide-react";
/**
 * Seller trust card: avatar, name, KYC badge, trust %, rating, member
 * since, and a link to the public seller page.
 */
import Link from "next/link";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { initials, memberSince, trustLabel } from "@/lib/format";

export function SellerTrustCard({ seller }: Readonly<{ seller: ListingSellerView }>) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <Avatar className="size-11 border border-border">
            <AvatarFallback className={`${seller.avatarBg} font-display font-bold text-white`}>
              {initials(seller.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-display font-semibold">
              <span className="truncate">{seller.name}</span>
              {seller.kycStatus === "verified" ? (
                <BadgeCheck
                  aria-label="KYC verified"
                  className="size-4 shrink-0 text-emerald-500"
                />
              ) : null}
            </p>
            <p className="text-xs text-muted-foreground">@{seller.handle}</p>
          </div>
        </div>

        <dl className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-muted/60 p-2">
            <dt className="text-[10px] tracking-wide text-muted-foreground uppercase">Trust</dt>
            <dd className="font-display text-sm font-bold text-primary">{seller.trustScore}%</dd>
            <dd className="text-[10px] text-muted-foreground">{trustLabel(seller.trustScore)}</dd>
          </div>
          <div className="rounded-lg bg-muted/60 p-2">
            <dt className="text-[10px] tracking-wide text-muted-foreground uppercase">Rating</dt>
            <dd className="flex items-center justify-center gap-1 font-display text-sm font-bold">
              <Star aria-hidden="true" className="size-3 fill-amber-400 text-amber-400" />
              {seller.rating}
            </dd>
            <dd className="text-[10px] text-muted-foreground">{seller.reviewsCount} reviews</dd>
          </div>
          <div className="rounded-lg bg-muted/60 p-2">
            <dt className="text-[10px] tracking-wide text-muted-foreground uppercase">Since</dt>
            <dd className="font-display text-sm font-bold">{memberSince(seller.memberSince)}</dd>
            <dd className="text-[10px] text-muted-foreground">member</dd>
          </div>
        </dl>

        <Button asChild variant="outline" size="sm" className="w-full">
          <Link href={`/sellers/${seller.id}`}>
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
            View seller profile
          </Link>
        </Button>
        {seller.locationCity ? (
          <Badge variant="outline" className="mx-auto text-[10px] text-muted-foreground">
            {seller.locationCity}
          </Badge>
        ) : null}
      </CardContent>
    </Card>
  );
}
