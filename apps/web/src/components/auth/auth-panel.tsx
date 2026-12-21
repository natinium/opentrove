"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Gem, ShieldCheck, TrendingUp } from "lucide-react";
/**
 * The split-screen editorial auth panel: the Deep Nebula left side with
 * the logo, a guest escape hatch, the headline, and live proof cards.
 */
import Link from "next/link";
import { OpenTroveLogo } from "@/components/brand/opentrove-logo";
import { api } from "@/lib/api-client";

/** Live proof counts for the bento cards. */
function useProofCounts() {
  return useQuery({
    queryKey: ["auth-proof"],
    queryFn: async () => {
      const [listings, categories] = await Promise.all([
        api.listings.searchPage({ limit: 1 }),
        api.categories.list(),
      ]);
      return { listings: listings.meta?.total ?? 0, categories: categories.length };
    },
    staleTime: 5 * 60_000,
  });
}

export function AuthPanel() {
  const { data } = useProofCounts();
  return (
    <aside className="nebula-gradient nebula-stars relative hidden flex-col justify-between p-10 md:flex md:min-h-dvh">
      <div className="flex flex-col gap-8">
        <div className="flex items-center justify-between">
          <OpenTroveLogo withWordmark className="size-9" />
        </div>
        <Link
          href="/explore"
          className="flex w-fit items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white/80 transition-colors hover:border-white/40 hover:text-white"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          Browse as Guest
        </Link>
        <div className="flex flex-col gap-3">
          <h2 className="font-display max-w-md text-3xl leading-tight font-bold text-white">
            Where verified neighbors{" "}
            <span className="bg-gradient-to-r from-[#C7D2FE] via-[#8B93F8] to-[#7548D2] bg-clip-text text-transparent">
              trade with trust.
            </span>
          </h2>
          <p className="max-w-sm text-sm text-white/70">
            Trust scores, escrow-ready deals, and live currency — on an open-source marketplace you
            can self-host.
          </p>
        </div>

        {/* Live bento proof cards */}
        <div className="grid max-w-md grid-cols-2 gap-3">
          <div className="rounded-xl border border-white/15 bg-white/5 p-3.5 backdrop-blur">
            <TrendingUp aria-hidden="true" className="size-4 text-[#C7D2FE]" />
            <p className="font-display text-2xl font-bold text-white">
              {data ? data.listings : "—"}
            </p>
            <p className="text-[11px] text-white/60">live listings</p>
          </div>
          <div className="rounded-xl border border-white/15 bg-white/5 p-3.5 backdrop-blur">
            <Gem aria-hidden="true" className="size-4 text-[#C7D2FE]" />
            <p className="font-display text-2xl font-bold text-white">
              {data ? data.categories : "—"}
            </p>
            <p className="text-[11px] text-white/60">curated categories</p>
          </div>
          <div className="col-span-2 flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 p-3.5 backdrop-blur">
            <ShieldCheck aria-hidden="true" className="size-4 text-emerald-400" />
            <p className="text-[11px] text-white/70">
              KYC-verified sellers, moderation queue, and safe-trade guidance built in.
            </p>
          </div>
        </div>
      </div>
      <p className="text-[11px] text-white/40">
        opentrove — open-source local commerce, refined. MIT licensed.
      </p>
    </aside>
  );
}
