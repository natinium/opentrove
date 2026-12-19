"use client";

/**
 * `ChartCanvas` — the only chart surface in the ops plane. A thin,
 * lifecycle-safe wrapper around `chart.js/auto`:
 *
 * - Owns the `<canvas>` ref; destroys the previous `Chart` instance before
 *   creating a new one (and on unmount), so HMR or navigation can never
 *   produce Chart.js "Canvas is already in use" errors.
 * - Reads the active light/dark theme so grid lines, ticks, and legends
 *   adapt to Deep Nebula Dark vs Clean Light automatically.
 * - Kinds: gradient `area` (Royal Cobalt fill), `bar` (Deep Cobalt bars
 *   with cyan hover), and `doughnut` (the ops palette).
 */
import Chart, { type ChartConfiguration } from "chart.js/auto";
import { useEffect, useMemo, useRef } from "react";
import { usePreferences } from "@/hooks/use-preferences";

export type AdminChartKind = "area" | "bar" | "doughnut";

export interface AdminChartDataset {
  label: string;
  data: number[];
  /** Solid color; the area gradient is derived from it for `kind: "area"`. */
  color?: string;
  /** Per-slice colors (doughnut) — defaults to the ops palette. */
  colors?: string[];
}

export interface ChartCanvasProps {
  kind: AdminChartKind;
  labels: string[];
  datasets: AdminChartDataset[];
  /** Wrapper height in pixels. */
  height?: number;
  /** Custom tick/tooltip formatting (defaults to compact Intl numbers). */
  formatValue?: (value: number) => string;
  /** Accessible chart description. */
  ariaLabel: string;
  /** Stack bar datasets (defaults to false). */
  stacked?: boolean;
}

const DOUGHNUT_PALETTE = ["#10B981", "#F59E0B", "#F43F5E", "#7548D2", "#261598", "#4F46E5"];

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function defaultFormat(value: number): string {
  return compact.format(value);
}

export function ChartCanvas({
  kind,
  labels,
  datasets,
  height = 260,
  formatValue = defaultFormat,
  ariaLabel,
  stacked = false,
}: Readonly<ChartCanvasProps>) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);
  const { theme } = usePreferences();
  const dark = theme === "dark";

  const configuration = useMemo<ChartConfiguration>(() => {
    const grid = dark ? "rgba(199, 210, 254, 0.12)" : "rgba(30, 27, 75, 0.10)";
    const ticks = dark ? "#a5b4fc" : "#475569";

    if (kind === "doughnut") {
      const dataset = datasets[0];
      return {
        type: "doughnut" as const,
        data: {
          labels,
          datasets: [
            {
              label: dataset?.label ?? "",
              data: dataset?.data ?? [],
              backgroundColor: dataset?.colors ?? DOUGHNUT_PALETTE,
              borderColor: dark ? "#080523" : "#ffffff",
              borderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "62%",
          plugins: {
            legend: {
              position: "right" as const,
              labels: { color: ticks, boxWidth: 10, usePointStyle: true },
            },
            tooltip: {
              callbacks: {
                label: (item: unknown) => {
                  const slice = item as { label?: string; parsed: number };
                  return `${slice.label ?? ""}: ${formatValue(slice.parsed)}`;
                },
              },
            },
          },
        },
      };
    }

    if (kind === "bar") {
      return {
        type: "bar" as const,
        data: {
          labels,
          datasets: datasets.map((dataset, index) => ({
            label: dataset.label,
            data: dataset.data,
            backgroundColor: dataset.color ?? (index === 0 ? "#261598" : "#7548D2"),
            hoverBackgroundColor: dataset.color ?? (index === 0 ? "#00E7FF" : "#4F46E5"),
            borderRadius: 6,
            maxBarThickness: 34,
          })),
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { stacked, grid: { display: false }, ticks: { color: ticks } },
            y: { stacked, beginAtZero: true, grid: { color: grid }, ticks: { color: ticks } },
          },
          plugins: {
            legend: { display: datasets.length > 1, labels: { color: ticks, usePointStyle: true } },
            tooltip: {
              callbacks: {
                label: (item: unknown) => {
                  const bar = item as { dataset: { label?: string }; parsed: { y?: number } };
                  return `${bar.dataset.label ?? ""}: ${formatValue(bar.parsed?.y ?? 0)}`;
                },
              },
            },
          },
        },
      };
    }

    // Gradient area line chart.
    return {
      type: "line" as const,
      data: {
        labels,
        datasets: datasets.map((dataset, index) => ({
          label: dataset.label,
          data: dataset.data,
          borderColor: dataset.color ?? (index === 0 ? "#4F46E5" : "#7548D2"),
          // Scriptable fill: Royal Cobalt fading to transparent, drawn from
          // the chart area top down (created lazily per render).
          backgroundColor: (context: {
            chart: { ctx: CanvasRenderingContext2D; chartArea?: { top: number; bottom: number } };
          }) => {
            const { ctx, chartArea } = context.chart;
            if (!chartArea) return `${dataset.color ?? "#4F46E5"}33`;
            const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            gradient.addColorStop(0, `${dataset.color ?? "#4F46E5"}cc`);
            gradient.addColorStop(1, `${dataset.color ?? "#4F46E5"}00`);
            return gradient;
          },
          fill: true,
          tension: 0.35,
          pointRadius: 0,
          pointHoverRadius: 4,
          borderWidth: 2,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index" as const, intersect: false },
        scales: {
          x: { grid: { display: false }, ticks: { color: ticks, maxTicksLimit: 8 } },
          y: { beginAtZero: true, grid: { color: grid }, ticks: { color: ticks } },
        },
        plugins: {
          legend: { display: datasets.length > 1, labels: { color: ticks, usePointStyle: true } },
          tooltip: {
            callbacks: {
              label: (item: unknown) => {
                const point = item as { dataset: { label?: string }; parsed: { y?: number } };
                return `${point.dataset.label ?? ""}: ${formatValue(point.parsed?.y ?? 0)}`;
              },
            },
          },
        },
      },
    };
  }, [dark, formatValue, kind, labels, datasets, stacked]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    // Destroy any live instance first — the canvas may still be owned by
    // a previous chart after an HMR or prop change.
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const config = configuration as ChartConfiguration;
    chartRef.current = new Chart(canvas, config);

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [configuration]);

  return (
    <div style={{ height }} role="img" aria-label={ariaLabel} className="w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}
