/**
 * No Floating Switcher Dock test: the prototype's floating bottom switcher
 * must never appear in production layout components — asserted both by
 * scanning layout sources and by rendering the StorefrontShell.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StorefrontShell } from "@/components/layout/storefront-shell";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

/** Recursive source scan under a directory. */
function collectSourceFiles(dir: string): string[] {
  const entries: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      entries.push(...collectSourceFiles(full));
    } else if (/\.(tsx|ts)$/.test(name)) {
      entries.push(full);
    }
  }
  return entries;
}

const COMPONENT_ROOT = join(import.meta.dirname, "..", "components");
const APP_ROOT = join(import.meta.dirname, "..", "app");

describe("no floating switcher dock in production layouts", () => {
  afterEach(cleanup);

  it("renders the storefront shell without any floating dock element", () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <NuqsTestingAdapter searchParams="?">
          <StorefrontShell>
            <p>Marketplace content</p>
          </StorefrontShell>
        </NuqsTestingAdapter>
      </QueryClientProvider>,
    );

    expect(screen.getByText("Marketplace content")).toBeInTheDocument();
    expect(container.querySelector("[data-floating-dock]")).toBeNull();
    expect(container.querySelector("[data-floating-switcher]")).toBeNull();
    // No fixed bottom bar exists at all in the shell chrome.
    const fixed = Array.from(container.querySelectorAll<HTMLElement>("[class*='fixed bottom']"));
    expect(fixed).toHaveLength(0);
  });

  it("keeps floating-dock identifiers out of layout component sources", () => {
    const banned =
      /floating[-_ ]?(switcher|dock)|switcher[-_ ]?dock|FloatingSwitcher|BottomDock|bottom[-_]?dock/i;
    for (const file of [
      ...collectSourceFiles(join(COMPONENT_ROOT, "layout")),
      ...collectSourceFiles(join(COMPONENT_ROOT, "providers")),
      ...collectSourceFiles(APP_ROOT),
    ]) {
      const source = readFileSync(file, "utf8");
      expect(banned.test(source), `${file} contains a banned floating dock identifier`).toBe(false);
    }
  });

  it("never imports the prototype switcher from any component", () => {
    for (const file of collectSourceFiles(COMPONENT_ROOT)) {
      const source = readFileSync(file, "utf8");
      expect(
        /from\s+["'].*(?:floating|dock)/i.test(source),
        `${file} imports a floating dock module`,
      ).toBe(false);
    }
  });
});
