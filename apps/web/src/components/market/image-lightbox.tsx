"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
/**
 * Global image lightbox driven by the marketplace UI store: full-screen
 * dialog with keyboard navigation and thumbnails.
 */
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useMarketplaceUiStore } from "@/stores/marketplace-ui-store";

export function ImageLightbox() {
  const { lightbox, closeLightbox, setLightboxIndex } = useMarketplaceUiStore();
  const urls = lightbox?.urls ?? [];
  const index = lightbox?.index ?? 0;

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") setLightboxIndex(Math.min(index + 1, urls.length - 1));
      if (event.key === "ArrowLeft") setLightboxIndex(Math.max(index - 1, 0));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightbox, index, urls.length, setLightboxIndex]);

  return (
    <Dialog open={lightbox !== null} onOpenChange={(open) => !open && closeLightbox()}>
      <DialogContent className="max-w-4xl border-border/60 bg-card p-0 sm:rounded-2xl [&>button]:right-3 [&>button]:top-3 [&>button]:z-10">
        <DialogTitle className="sr-only">Image viewer</DialogTitle>
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-lg bg-black/80">
          {urls.length > 0 ? (
            // biome-ignore lint/performance/noImgElement: lightbox renders user-provided blob URLs at unknown sizes
            <img src={urls[index]} alt="" className="h-full w-full object-contain" />
          ) : null}
          {urls.length > 1 ? (
            <>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Previous image"
                className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full"
                onClick={() => setLightboxIndex(Math.max(index - 1, 0))}
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Next image"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full"
                onClick={() => setLightboxIndex(Math.min(index + 1, urls.length - 1))}
              >
                <ChevronRight aria-hidden="true" className="size-4" />
              </Button>
            </>
          ) : null}
        </div>
        {urls.length > 1 ? (
          <div className="flex gap-2 overflow-x-auto rounded-b-lg bg-card p-3">
            {urls.map((url, thumbIndex) => (
              <button
                key={url}
                type="button"
                aria-label={`Show image ${thumbIndex + 1}`}
                onClick={() => setLightboxIndex(thumbIndex)}
                className={`relative size-14 shrink-0 overflow-hidden rounded-md border ${
                  thumbIndex === index ? "border-primary" : "border-border"
                }`}
              >
                {/* biome-ignore lint/performance/noImgElement: thumbnail strip over dynamic blob urls */}
                <img src={url} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        ) : null}
        {lightbox ? (
          <Button
            variant="outline"
            size="icon"
            aria-label="Close image viewer"
            className="absolute -top-10 right-0 rounded-full sm:hidden"
            onClick={closeLightbox}
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
