import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingSections } from "@/components/landing/landing-page-sections";

/**
 * Landing page render suite (Phase 9A): hero copy, HeroPreview seeded
 * cards, proof strip, code tabs, benchmarks, comparison table, and footer
 * links — all against the deterministic preview data (no network).
 */

// jsdom lacks the async clipboard API; stub it so copy buttons resolve.
if (!navigator.clipboard) {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async () => undefined },
    configurable: true,
  });
}

// vitest globals are disabled, so RTL's auto-cleanup never registers.
afterEach(cleanup);

describe("(landing) product landing page", () => {
  it("renders the hero headline and both outcome-naming CTAs", () => {
    render(<LandingSections />);
    expect(
      screen.getByRole("heading", { level: 1, name: /trust as infrastructure/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /explore the live demo/i })).toHaveAttribute(
      "href",
      "/explore",
    );
    expect(screen.getByRole("link", { name: /deploy in five minutes/i })).toHaveAttribute(
      "href",
      expect.stringMatching(/quick-start$/),
    );
  });

  it("renders the agent-literate chip strip (llms.txt, MCP, API reference)", () => {
    render(<LandingSections />);
    expect(screen.getAllByRole("link", { name: "llms.txt" }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("link", { name: /MCP Server/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /API Reference/i })).toBeInTheDocument();
  });

  it("renders at least 3 seeded HeroPreview listing cards with real titles", () => {
    render(<LandingSections />);
    const cards = screen.getAllByTestId("listing-card");
    expect(cards.length).toBeGreaterThanOrEqual(3);
    // 1:1 with the live /explore demo seed
    expect(screen.getAllByText(/MacBook Pro M4 Max/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Porsche 911 Carrera GTS/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Sony A7 IV Creator Kit/).length).toBeGreaterThanOrEqual(1);
  });

  it("shows the measured proof strip numbers", () => {
    render(<LandingSections />);
    expect(screen.getAllByText("0.30 ms").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("94%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("267").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("39").length).toBeGreaterThanOrEqual(1);
  });

  it("switches code tabs and exposes copy buttons", async () => {
    const user = userEvent.setup();
    render(<LandingSections />);
    // Default tab: platform config
    expect(screen.getAllByText(/defineConfig/).length).toBeGreaterThanOrEqual(1);
    await user.click(screen.getByRole("tab", { name: /MCP Client/i }));
    expect(screen.getAllByText(/"mcpServers"/).length).toBeGreaterThanOrEqual(1);
    await user.click(screen.getByRole("tab", { name: /curl llms\.txt/i }));
    expect(screen.getAllByText(/llms-full\.txt/).length).toBeGreaterThanOrEqual(1);
    const copyButtons = screen.getAllByRole("button", { name: /^Copy /i });
    expect(copyButtons.length).toBeGreaterThanOrEqual(1);
    await user.click(copyButtons[0] as HTMLElement);
  });

  it("renders the benchmarks section with the reproduction command", () => {
    render(<LandingSections />);
    expect(screen.getAllByText(/Measured, not claimed/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("pnpm bench").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("link", { name: /BENCHMARKS\.md/i })).toHaveAttribute(
      "href",
      expect.stringMatching(/github\.com\/natinium\/opentrove/),
    );
  });

  it("renders the comparison table against four platforms", () => {
    render(<LandingSections />);
    const tables = screen.getAllByRole("table");
    expect(tables.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("columnheader", { name: "OpenTrove" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Osclass" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Hosted SaaS" })).toBeInTheDocument();
    expect(screen.getAllByRole("row").length).toBeGreaterThanOrEqual(8);
  });

  it("renders the deploy terminal steps", () => {
    render(<LandingSections />);
    expect(
      screen.getAllByText(/git clone https:\/\/github\.com\/natinium\/opentrove\.git/).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/pnpm db:migrate && pnpm db:seed/).length).toBeGreaterThanOrEqual(1);
  });

  it("exposes the demo-admin ops CTA", () => {
    render(<LandingSections />);
    expect(screen.getAllByRole("link", { name: /Try Admin Ops/i })[0]).toHaveAttribute(
      "href",
      "/auth/sign-in",
    );
    expect(screen.getAllByText(/admin@opentrove\.dev/).length).toBeGreaterThanOrEqual(1);
  });
});

describe("(landing) footer", () => {
  it("links the marketplace, docs, brand kit, and agent surfaces", () => {
    render(<LandingFooter />);
    expect(screen.getByRole("link", { name: /Explore marketplace/i })).toHaveAttribute(
      "href",
      "/explore",
    );
    expect(screen.getByRole("link", { name: "Brand kit" })).toHaveAttribute("href", "/brand");
    expect(screen.getByRole("link", { name: "llms.txt" })).toHaveAttribute(
      "href",
      expect.stringMatching(/llms\.txt$/),
    );
    expect(screen.getByRole("link", { name: "llms-full.txt" })).toHaveAttribute(
      "href",
      expect.stringMatching(/llms-full\.txt$/),
    );
    expect(screen.getByRole("link", { name: "GitHub" })).toHaveAttribute(
      "href",
      expect.stringMatching(/github\.com\/natinium\/opentrove/),
    );
  });
});
