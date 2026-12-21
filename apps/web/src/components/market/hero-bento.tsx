"use client";

import { ArrowRight, BookOpen, MapPin, Package, PlayCircle, Sparkles } from "lucide-react";
/**
 * Storefront bento hero: live verified listing count and search radius on
 * the Deep Nebula panel, with trending search chips; the "self-host, brand
 * & moderate" card on the right.
 */
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DOCS_URL } from "@/lib/site";

const TRENDING = ["MacBook", "Porsche", "Sony", "Addis Ababa", "Watch"];

export function HeroBento({ totalListings }: Readonly<{ totalListings: number | undefined }>) {
  return (
    <section className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-8 sm:px-6 md:grid-cols-12">
      {/* Left: nebula headline panel (8 cols) */}
      <div className="nebula-gradient nebula-stars relative overflow-hidden rounded-2xl border border-border/40 p-6 md:col-span-8 md:p-10">
        <div className="flex flex-col items-start gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="aurora-gradient border-0 text-primary-foreground">
              <Sparkles aria-hidden="true" className="size-3.5" />
              Marketplace live
            </Badge>
            <Badge variant="outline" className="border-white/20 bg-white/5 text-white/80">
              <Package aria-hidden="true" className="size-3.5" />
              {typeof totalListings === "number" ? `${totalListings} listings` : "Loading…"}
            </Badge>
            <Badge variant="outline" className="border-white/20 bg-white/5 text-white/80">
              <MapPin aria-hidden="true" className="size-3.5" />
              25 km radius
            </Badge>
          </div>
          <h1 className="font-display max-w-xl text-3xl leading-tight font-bold tracking-tight text-white md:text-5xl">
            Open-source local commerce,{" "}
            <span className="bg-gradient-to-r from-[#C7D2FE] via-[#8B93F8] to-[#7548D2] bg-clip-text text-transparent">
              refined.
            </span>
          </h1>
          <p className="max-w-lg text-sm text-white/70 md:text-base">
            Buy and sell with verified neighbors — trust scores, escrow-ready deals, and live
            currency for USD, ETB, EUR, and GBP.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {TRENDING.map((term) => (
              <Link
                key={term}
                href={`/explore?q=${encodeURIComponent(term)}`}
                className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-white/80 transition-colors hover:border-white/40 hover:text-white"
              >
                {term}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Right: self-host / brand card (4 cols) */}
      <Card className="flex flex-col justify-between md:col-span-4">
        <CardHeader>
          <CardTitle className="font-display">Self-host, brand &amp; moderate</CardTitle>
          <CardDescription>
            Open-source under MIT. Run your own marketplace, reskin it with the brand kit, and
            moderate with a full ops control plane.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <Button asChild className="royal-gradient border-0 text-primary-foreground">
            <Link href="/post">
              Sell Item <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </Button>
          <Button
            asChild
            variant="secondary"
            className="border-0 aurora-gradient text-primary-foreground"
          >
            <Link href="/auth/sign-in">
              <PlayCircle aria-hidden="true" className="size-4" />
              Try the Live Demo
            </Link>
          </Button>
          <Button asChild variant="outline">
            <a href={DOCS_URL} target="_blank" rel="noreferrer">
              <BookOpen aria-hidden="true" className="size-4" />
              Read Docs
            </a>
          </Button>
        </CardContent>
      </Card>
    </section>
  );
}
