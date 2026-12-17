"use client";

/**
 * Storefront announcement strip: reads the active announcement from the
 * API and renders a Deep Nebula gradient banner (variant-aware). Dismissal
 * persists client-side per announcement id.
 */
import { Megaphone, X } from "lucide-react";
import { useActiveAnnouncement } from "@/hooks/api/catalog";
import { cn } from "@/lib/utils";
import { useMarketplaceUiStore } from "@/stores/marketplace-ui-store";

const VARIANT_CLASS: Record<string, string> = {
  nebula: "nebula-gradient",
  royal: "royal-gradient",
  aurora: "aurora-gradient",
};

export function AnnouncementStrip() {
  const { data, isLoading } = useActiveAnnouncement();
  const announcement = data?.announcement ?? null;
  const { dismissedAnnouncementId, dismissAnnouncement } = useMarketplaceUiStore();

  if (isLoading || !announcement || dismissedAnnouncementId === announcement.id) {
    return null;
  }

  return (
    <div
      role="status"
      className={cn(
        "relative flex items-center justify-center gap-2 px-4 py-2 text-center text-xs font-medium text-primary-foreground sm:text-sm",
        VARIANT_CLASS[announcement.variant] ?? VARIANT_CLASS.nebula,
      )}
    >
      <Megaphone aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="line-clamp-1">{announcement.text}</span>
      <button
        type="button"
        aria-label="Dismiss announcement"
        onClick={() => dismissAnnouncement(announcement.id)}
        className="absolute right-2 rounded-md p-1 opacity-80 transition-opacity hover:opacity-100"
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </div>
  );
}
