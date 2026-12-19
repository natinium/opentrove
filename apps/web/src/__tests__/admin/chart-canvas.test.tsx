/**
 * ChartCanvas suite: the chart.js wrapper must mount, rebuild cleanly on
 * data changes (period toggles), and destroy instances on unmount — so
 * navigation and HMR can never hit "Canvas is already in use".
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const destroyed: number[] = [];
let constructed = 0;

vi.mock("chart.js/auto", () => ({
  default: class FakeChart {
    readonly id: number;
    constructor(canvas: HTMLCanvasElement, config: unknown) {
      constructed += 1;
      this.id = constructed;
      expect(canvas).toBeInstanceOf(HTMLCanvasElement);
      expect(config).toBeTruthy();
    }
    destroy() {
      destroyed.push(this.id);
    }
  },
}));

vi.mock("@/hooks/use-preferences", () => ({
  usePreferences: () => ({ theme: "dark" as const, currency: "USD" as const }),
}));

import { ChartCanvas } from "@/components/admin/chart-canvas";

describe("ChartCanvas lifecycle", () => {
  beforeAll(() => {
    // jsdom has no canvas rasterizer; Chart.js only needs a 2d context stub.
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      {} as CanvasRenderingContext2D,
    );
  });
  afterEach(() => {
    cleanup();
    destroyed.length = 0;
    constructed = 0;
  });

  it("creates exactly one Chart on mount", () => {
    render(
      <ChartCanvas
        kind="area"
        ariaLabel="velocity"
        labels={["Mon", "Tue"]}
        datasets={[{ label: "Revenue", data: [1, 2] }]}
      />,
    );
    expect(constructed).toBe(1);
    expect(destroyed).toHaveLength(0);
  });

  it("destroys the previous instance when the data changes (period switch)", () => {
    const view = render(
      <ChartCanvas
        kind="area"
        ariaLabel="velocity 7d"
        labels={["Mon", "Tue"]}
        datasets={[{ label: "Revenue", data: [1, 2] }]}
      />,
    );
    expect(constructed).toBe(1);

    // Switching the horizon re-renders with new labels + data.
    view.rerender(
      <ChartCanvas
        kind="area"
        ariaLabel="velocity 30d"
        labels={Array.from({ length: 30 }, (_, i) => `d${i}`)}
        datasets={[{ label: "Revenue", data: Array.from({ length: 30 }, (_, i) => i) }]}
      />,
    );
    expect(constructed).toBe(2);
    expect(destroyed).toEqual([1]);

    view.rerender(
      <ChartCanvas
        kind="bar"
        ariaLabel="inquiries"
        labels={["a", "b"]}
        datasets={[{ label: "Inquiries", data: [5, 6] }]}
      />,
    );
    expect(constructed).toBe(3);
    expect(destroyed).toEqual([1, 2]);
  });

  it("destroys the live instance on unmount", () => {
    const view = render(
      <ChartCanvas
        kind="doughnut"
        ariaLabel="status split"
        labels={["approved", "pending"]}
        datasets={[{ label: "Listings", data: [7, 3] }]}
      />,
    );
    view.unmount();
    expect(destroyed).toEqual([1]);
  });
});
