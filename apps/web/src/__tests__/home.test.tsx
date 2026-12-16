import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { OpenTroveLogo } from "@/components/brand/opentrove-logo";

describe("<OpenTroveLogo />", () => {
  it("renders the faceted gem mark with an opentrove label", () => {
    render(<OpenTroveLogo />);
    expect(screen.getByRole("img", { name: "opentrove" })).toBeInTheDocument();
  });

  it("renders all seven gem facets", () => {
    const { container } = render(<OpenTroveLogo />);
    const polygons = container.querySelectorAll("svg polygon[points]");
    // 7 fill facets + 7 edge outlines = 14 polygons in total.
    expect(polygons).toHaveLength(14);
  });

  it("renders the wordmark and tag chip when requested", () => {
    render(<OpenTroveLogo withWordmark tag="Web" />);
    expect(screen.getByText("opentrove", { selector: ".font-display" })).toBeInTheDocument();
    expect(screen.getByText("Web")).toBeInTheDocument();
  });
});
