// @vitest-environment jsdom
import { BRAND_TOKENS } from "@opentrove/core";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BrandGradientRow, BrandSwatchGrid } from "@/components/brand-swatch-grid";

afterEach(cleanup);

describe("<BrandSwatchGrid />", () => {
  it("renders every canonical Deep Nebula token with light and dark swatches", () => {
    render(<BrandSwatchGrid />);

    // One card per token, each with a light + dark click-to-copy swatch.
    for (const token of BRAND_TOKENS) {
      const name = screen.getByText(token.name);
      expect(name).toBeInTheDocument();
      expect(screen.getByTitle(`Copy ${token.name} (light) = ${token.light}`)).toBeInTheDocument();
      expect(screen.getByTitle(`Copy ${token.name} (dark) = ${token.dark}`)).toBeInTheDocument();
    }

    const swatches = screen.getAllByRole("button");
    expect(swatches).toHaveLength(BRAND_TOKENS.length * 2);
  });

  it("copies the Deep Nebula core HEX values on click", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);

    render(<BrandSwatchGrid />);

    const darkSwatch = screen.getByTitle("Copy background (dark) = #000008");
    expect(darkSwatch.querySelector(".lucide-copy")).not.toBeNull();
    expect(darkSwatch.querySelector(".lucide-check")).toBeNull();

    await user.click(darkSwatch);
    expect(writeText).toHaveBeenCalledWith("#000008");

    await user.click(screen.getByTitle("Copy primary (light) = #010094"));
    expect(writeText).toHaveBeenCalledWith("#010094");

    await user.click(screen.getByTitle("Copy ring (dark) = #7548D2"));
    expect(writeText).toHaveBeenCalledWith("#7548D2");

    // The last-copied swatch confirms with the check icon (async state update).
    await waitFor(() =>
      expect(
        screen.getByTitle("Copy ring (dark) = #7548D2").querySelector(".lucide-check"),
      ).not.toBeNull(),
    );
    writeText.mockRestore();
  });
});

describe("<BrandGradientRow />", () => {
  it("renders the three signature gradients", () => {
    render(<BrandGradientRow />);
    expect(screen.getByText("nebula")).toBeInTheDocument();
    expect(screen.getByText("royal")).toBeInTheDocument();
    expect(screen.getByText("aurora")).toBeInTheDocument();
  });
});
