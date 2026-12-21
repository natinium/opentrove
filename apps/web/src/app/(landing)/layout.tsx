/**
 * `(landing)` route group layout: the dedicated marketing chrome — sticky
 * landing nav and footer only. No storefront search bar, no announcement
 * strip, no compare tray.
 */
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingNav } from "@/components/landing/landing-nav";

/**
 * The landing hero renders the real `ListingCardView` (clock-derived
 * relative timestamps) and Next 16.5.1 double-inserts streamed Suspense
 * holes on instantly-prerendered routes, so the group opts out of instant
 * prerendering and renders at request time (`connection()` in the page).
 */
export const instant = false;

export default function LandingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex min-h-dvh flex-col">
      <LandingNav />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <LandingFooter />
    </div>
  );
}
