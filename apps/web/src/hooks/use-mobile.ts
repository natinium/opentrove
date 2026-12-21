"use client";

import * as React from "react";

const QUERY = "(max-width: 767px)";

/**
 * Tracks the Tailwind `md` breakpoint. Powers the admin `<Sidebar>`'s
 * mobile (Sheet-based) rendering mode.
 */
export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined);

  React.useEffect(() => {
    const mediaQuery = window.matchMedia(QUERY);
    const onChange = () => setIsMobile(window.innerWidth < 768);
    mediaQuery.addEventListener("change", onChange);
    onChange();
    return () => mediaQuery.removeEventListener("change", onChange);
  }, []);

  return !!isMobile;
}
