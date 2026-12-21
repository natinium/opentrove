"use client";

/**
 * `OpsChart` — the only chart surface in the ops plane (Phase 9C): a
 * typed wrapper over `@tanstack/charts@1.5.1` replacing `ChartCanvas`
 * (chart.js). Kinds: gradient `area`, `bar` (+stacked), `doughnut`
 * (polar subpath), and guide-free `sparkline` for KPI cards.
 *
 * Design-system contract (MASTER_DESIGN_SYSTEM.md):
 * - colors come from `--ts-chart-1..6` (mapped 1:1 to `--chart-1..6`);
 * - series are never distinguished by hue alone — dual line styles
 *   (`solid`/`dashed`) accompany multi-series line/area charts;
 * - every chart renders an accessible `<details>` data-table fallback
 *   plus `ariaLabel`; keyboard + click `onSelect` drilldowns feed nuqs.
 *
 * Definitions are built in client components (`defineChart` holds scale
 * instances and callbacks that cannot cross the RSC boundary); data
 * crosses as plain props. Each kind keeps its own concrete definition so
 * mark/scale inference stays exact — no casts, no `any`.
 */
import { areaY, barY, defineChart, lineY } from "@tanstack/charts";
import { pie, polar, radialArc } from "@tanstack/charts/polar";
import { Chart, type ChartTooltipBodyRenderContext } from "@tanstack/charts/react/tooltip";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scalePoint } from "@tanstack/charts/scales/point";
import { tooltip } from "@tanstack/charts/tooltip";
import { ChevronDown } from "lucide-react";
import { useMemo } from "react";

/** Visual palette entry index (maps to `--ts-chart-N`). */
export type OpsChartColor = 1 | 2 | 3 | 4 | 5 | 6;

const TS_VAR: Record<OpsChartColor, string> = {
  1: "var(--ts-chart-1)",
  2: "var(--ts-chart-2)",
  3: "var(--ts-chart-3)",
  4: "var(--ts-chart-4)",
  5: "var(--ts-chart-5)",
  6: "var(--ts-chart-6)",
};

/** Status split palette (doughnut slices), order follows the ops ramp. */
export const OPS_STATUS_COLORS = [
  "var(--chart-3)",
  "var(--chart-2)",
  "var(--destructive)",
  "var(--chart-4)",
  "var(--chart-1)",
  "var(--chart-6)",
  "var(--muted-foreground)",
];

/** One named series of a cartesian chart. */
export interface OpsChartSeries {
  label: string;
  data: number[];
  /** Palette index (defaults walk the Deep Nebula chart ramp). */
  color?: OpsChartColor;
  /** Secondary series render dashed (redundant series encoding). */
  dashed?: boolean;
}

export interface OpsChartProps {
  kind: "area" | "bar" | "doughnut" | "sparkline";
  /** X labels (category axis) — one per datum. */
  labels: string[];
  /** 1..n named series; doughnut uses the first series' data as slices. */
  series: OpsChartSeries[];
  /** Per-slice colors for `doughnut` (aligned with `labels`). */
  sliceColors?: string[];
  /** Wrapper height in pixels (sparkline default 36). */
  height?: number;
  /** Accessible chart description (required). */
  ariaLabel: string;
  /** Formats tooltip/fallback values (defaults to compact Intl). */
  formatValue?: (value: number) => string;
  /** Keyboard/click drilldown (single-series charts only). */
  onSelect?: (index: number, label: string) => void;
  /** Accessible fallback table label. */
  fallbackLabel?: string;
  /** Hide the `<details>` fallback (sparklines hide it by default). */
  hideFallback?: boolean;
  className?: string;
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function defaultFormat(value: number): string {
  return compact.format(value);
}

/** Shared tooltip body: color dot + label + formatted value per point. */
function renderTooltipBody(
  context: ChartTooltipBodyRenderContext,
  format: (value: number) => string,
): React.ReactNode {
  return (
    <div className="min-w-32 space-y-1">
      {context.points.map((point) => (
        <div key={point.key} className="flex items-center justify-between gap-3 text-xs">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              aria-hidden="true"
              className="inline-block size-2 rounded-full"
              style={{ background: point.color }}
            />
            {point.groupLabel}
          </span>
          <span className="font-mono tabular-nums">{format(Number(point.yValue))}</span>
        </div>
      ))}
    </div>
  );
}

/** Builds the accessible fallback table rows. */
function FallbackTable({
  labels,
  series,
  formatValue,
  ariaLabel,
}: Readonly<{
  labels: string[];
  series: OpsChartSeries[];
  formatValue: (value: number) => string;
  ariaLabel: string;
}>) {
  return (
    <details className="mt-2">
      <summary className="flex cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ChevronDown aria-hidden="true" className="size-3.5" />
        {ariaLabel} — data table
      </summary>
      <div className="mt-2 max-h-44 overflow-y-auto">
        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">{ariaLabel} values</caption>
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th scope="col" className="py-1 pr-2 font-medium">
                {series.length > 1 ? "Series / point" : "Point"}
              </th>
              <th scope="col" className="py-1 pr-2 font-medium">
                Value
              </th>
            </tr>
          </thead>
          <tbody>
            {series.flatMap((entry) =>
              entry.data.map((value, index) => (
                <tr
                  key={`${entry.label}-${labels[index] ?? `row-${index}`}`}
                  className="border-b border-border/50 last:border-0"
                >
                  <td className="py-1 pr-2 text-muted-foreground">
                    {series.length > 1 ? (
                      <span>
                        <span className="font-medium text-foreground">{entry.label}</span>
                        {" · "}
                        {labels[index] ?? index}
                      </span>
                    ) : (
                      (labels[index] ?? String(index))
                    )}
                  </td>
                  <td className="py-1 pr-2 tabular-nums">{formatValue(value)}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function OpsChart({
  kind,
  labels,
  series,
  sliceColors,
  height = 260,
  ariaLabel,
  formatValue = defaultFormat,
  onSelect,
  fallbackLabel,
  hideFallback = false,
  className,
}: Readonly<OpsChartProps>) {
  const format = useMemo(() => formatValue ?? defaultFormat, [formatValue]);
  const primary = series[0];

  // Cartesian rows: label + one numeric slot per series (accessor-based
  // channels keep inference exact without correlated-key typing).
  const rows = useMemo(
    () =>
      labels.map((label, index) => ({
        label,
        values: series.map((entry) => entry.data[index] ?? 0),
      })),
    [labels, series],
  );

  const cartesianDefinition = useMemo(() => {
    const marks = series.map((entry, seriesIndex) => {
      const stroke = TS_VAR[entry.color ?? (((seriesIndex % 6) + 1) as OpsChartColor)];
      if (kind === "bar") {
        return [
          barY(rows, {
            x: "label",
            y: (row: (typeof rows)[number]) => row.values[seriesIndex],
            id: entry.label,
            fill: stroke,
          }),
        ];
      }
      // area: filled band + a crisp line on top; secondary series dashed.
      return [
        areaY(rows, {
          x: "label",
          y: (row: (typeof rows)[number]) => row.values[seriesIndex],
          id: `${entry.label}-area`,
          fill: stroke,
          fillOpacity: 0.18,
          stroke,
          strokeWidth: 2,
          ...(entry.dashed ? { strokeDasharray: "4 3" } : {}),
        }),
        lineY(rows, {
          x: "label",
          y: (row: (typeof rows)[number]) => row.values[seriesIndex],
          id: entry.label,
          stroke,
          strokeWidth: entry.dashed ? 1.75 : 2.25,
          ...(entry.dashed ? { strokeDasharray: "4 3" } : {}),
          points: series.length === 1,
        }),
      ];
    });

    return defineChart({
      marks: marks.flat(),
      scales: {
        x: {
          // Dense axes need band slots; sparse ones read better as points.
          scale:
            labels.length > 8 ? () => scaleBand().padding(0.18) : () => scalePoint().padding(0.28),
        },
        y: {
          scale: scaleLinear,
          nice: true,
          grid: true,
          axis: { ticks: { format: (value: number) => format(value) } },
        },
      },
      tooltip,
    });
  }, [kind, rows, series, labels.length, format]);

  const doughnutDefinition = useMemo(() => {
    const slices = pie(
      labels.map((label, index) => ({
        label,
        value: primary?.data[index] ?? 0,
      })),
      { value: "value" },
    );
    return defineChart({
      marks: [
        polar({
          inset: 6,
          radiusRatio: 0.94,
          marks: [
            radialArc(slices, {
              innerRadius: ({ radius }) => radius * 0.6,
              cornerRadius: 4,
              color: "label",
              key: "label",
            }),
          ],
          scales: { angle: null, radius: null },
        }),
      ],
      scales: { x: null, y: null },
      color: {
        domain: labels,
        range: sliceColors ?? OPS_STATUS_COLORS.slice(0, Math.max(1, labels.length)),
      },
      tooltip,
    });
  }, [labels, primary, sliceColors]);

  const sparkDefinition = useMemo(() => {
    const sparkRows = labels.map((label, index) => ({
      label,
      value: primary?.data[index] ?? 0,
    }));
    const stroke = primary?.color ? TS_VAR[primary.color] : "var(--ts-chart-1)";
    return defineChart({
      marks: [
        areaY(sparkRows, {
          x: "label",
          y: "value",
          fill: stroke,
          fillOpacity: 0.16,
          stroke,
          strokeWidth: 1.75,
        }),
      ],
      // Guide-free KPI host: real scales (cartesian marks require them)
      // with the visible axes omitted; the number is the reading.
      scales: {
        x: { scale: () => scalePoint().padding(0.2), axis: false },
        y: { scale: scaleLinear, nice: true, axis: false },
      },
      pointer: false,
      keyboard: false,
      tooltip: false,
    });
  }, [labels, primary]);

  const interactive = onSelect !== undefined && series.length === 1 && kind !== "sparkline";
  const showFallback = kind !== "sparkline" && !hideFallback;

  const shared = {
    height: kind === "sparkline" ? (height ?? 36) : height,
    ariaLabel,
    ...(interactive
      ? {
          onSelect: (point: { datum: unknown } | null) => {
            if (!point) return;
            const datum = point.datum as { label?: string } | undefined;
            const index = datum?.label !== undefined ? labels.indexOf(datum.label) : -1;
            onSelect(Math.max(index, 0), datum?.label ?? labels[0] ?? "");
          },
        }
      : {}),
    ...(kind === "sparkline"
      ? {}
      : {
          renderTooltipBody: (ctx: ChartTooltipBodyRenderContext) => renderTooltipBody(ctx, format),
        }),
  };

  return (
    <div className={className}>
      {kind === "doughnut" ? (
        <Chart definition={doughnutDefinition} {...shared} />
      ) : kind === "sparkline" ? (
        <Chart definition={sparkDefinition} {...shared} />
      ) : (
        <Chart definition={cartesianDefinition} {...shared} />
      )}
      {showFallback ? (
        <FallbackTable
          labels={labels}
          series={series}
          formatValue={format}
          ariaLabel={fallbackLabel ?? ariaLabel}
        />
      ) : null}
    </div>
  );
}
