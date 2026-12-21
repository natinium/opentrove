/**
 * `(landing)` route group layout: the dedicated marketing chrome — sticky
 * landing nav and footer only. No storefront search bar, no announcement
 * strip, no compare tray.
 */
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingNav } from "@/components/landing/landing-nav";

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
