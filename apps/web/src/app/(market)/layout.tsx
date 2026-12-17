/**
 * `(market)` route group layout: the shared storefront chrome for public
 * browsing (marketplace, listing detail, sellers, brand kit).
 */
import { StorefrontShell } from "@/components/layout/storefront-shell";

export default function MarketLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <StorefrontShell>{children}</StorefrontShell>;
}
