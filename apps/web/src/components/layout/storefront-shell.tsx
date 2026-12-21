/**
 * Shared storefront chrome: announcement strip, sticky consumer header,
 * and the footer. Used by the `(market)` and `(account)` route groups.
 */
import { AnnouncementStrip } from "@/components/layout/announcement-strip";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { ImageLightbox } from "@/components/market/image-lightbox";

export function StorefrontShell({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AnnouncementStrip />
      <SiteHeader />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <SiteFooter />
      <ImageLightbox />
    </div>
  );
}
