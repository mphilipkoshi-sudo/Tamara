"use client";

import { Bar, BarChart as RBarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axisFormat, formatValue, type ValueFormat } from "../ui/format";
import { seriesColor, type SeriesSpec } from "./palette";
import { ChartLegend, SrDataTable, TooltipBox, axisTick } from "./parts";
import type { Datum } from "./TimeSeriesChart";

export type BarChartProps = {
  data: Datum[];
  /** Key holding the category (x for columns, y for bars). */
  categoryKey: string;
  categoryFormat?: ValueFormat;
  series: SeriesSpec[];
  valueFormat?: ValueFormat;
  /** "columns" = vertical bars (time / ordered categories); "bars" = horizontal (ranked, long labels). Default "columns". */
  orientation?: "columns" | "bars";
  stacked?: boolean;
  /** Value at the bar tip (single, unstacked series only). Default true for bars orientation. */
  showValues?: boolean;
  height?: number;
  legend?: boolean;
  /** Width reserved for category labels in "bars" orientation. Default 120. */
  categoryWidth?: number;
  ariaLabel: string;
};

/** Thin bars (max 24px), 4px rounded data end, square at the baseline, 2px surface gap between stacked parts. */
export function BarChart(p: BarChartProps) {
  const orientation = p.orientation ?? "columns";
  const horizontal = orientation === "bars";
  const vFmt = p.valueFormat ?? "number";
  const cFmt = p.categoryFormat ?? "text";
  const colors = p.series.map((s, i) => seriesColor(s, i));
  const showLegend = p.legend ?? p.series.length > 1;
  const showValues = (p.showValues ?? horizontal) && p.series.length === 1 && !p.stacked;
  const height = p.height ?? (horizontal ? Math.max(160, p.data.length * 36 + 32) : 280);
  const tipFmt: ValueFormat = vFmt === "aed" || vFmt === "aedExact" ? "aedCompact" : vFmt;
  const radius = (i: number): [number, number, number, number] => {
    const isTop = !p.stacked || i === p.series.length - 1;
    if (!isTop) return [0, 0, 0, 0];
    return horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0];
  };

  return (
    <figure className="m-0 w-full min-w-0" aria-label={p.ariaLabel} role="figure">
      {showLegend ? (
        <ChartLegend className="mb-3" items={p.series.map((s, i) => ({ label: s.label, color: colors[i], shape: "rect" }))} />
      ) : null}
      <div style={{ height }} className="w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <RBarChart
            data={p.data}
            layout={horizontal ? "vertical" : "horizontal"}
            margin={{ top: 12, right: showValues && horizontal ? 64 : 16, bottom: 0, left: 0 }}
            barGap={2}
            barCategoryGap={horizontal ? "28%" : "24%"}
          >
            <CartesianGrid horizontal={!horizontal} vertical={horizontal} stroke="var(--grid)" />
            {horizontal ? (
              <>
                <XAxis type="number" tickFormatter={axisFormat(vFmt)} tick={axisTick} tickLine={false} axisLine={false} />
                <YAxis
                  type="category"
                  dataKey={p.categoryKey}
                  tickFormatter={(v) => formatValue(v, cFmt)}
                  tick={{ ...axisTick, fill: "var(--ink-2)" }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--axis)" }}
                  width={p.categoryWidth ?? 120}
                  interval={0}
                />
              </>
            ) : (
              <>
                <XAxis
                  dataKey={p.categoryKey}
                  tickFormatter={(v) => formatValue(v, cFmt)}
                  tick={axisTick}
                  tickLine={false}
                  axisLine={{ stroke: "var(--axis)" }}
                  tickMargin={8}
                  minTickGap={8}
                />
                <YAxis tickFormatter={axisFormat(vFmt)} tick={axisTick} tickLine={false} axisLine={false} width={52} />
              </>
            )}
            <Tooltip
              cursor={{ fill: "var(--surface-3)", opacity: 0.6 }}
              content={(tp) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const { active, payload } = tp as any;
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as Datum;
                const total = p.stacked ? p.series.reduce((a, s) => a + (Number(row[s.key]) || 0), 0) : null;
                return (
                  <TooltipBox
                    title={formatValue(row[p.categoryKey], cFmt === "monthShort" ? "month" : cFmt)}
                    format={vFmt}
                    rows={p.series.map((s, i) => ({ label: s.label, color: colors[i], value: row[s.key] }))}
                    footer={total !== null ? <>Total <b className="text-ink">{formatValue(total, vFmt)}</b></> : undefined}
                  />
                );
              }}
            />
            {p.series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                fill={colors[i]}
                stackId={p.stacked ? "a" : undefined}
                maxBarSize={24}
                radius={radius(i)}
                stroke={p.stacked ? "var(--surface)" : undefined}
                strokeWidth={p.stacked ? 2 : 0}
                isAnimationActive={false}
                activeBar={{ fillOpacity: 0.85 }}
              >
                {showValues ? (
                  <LabelList
                    dataKey={s.key}
                    position={horizontal ? "right" : "top"}
                    formatter={(v: unknown) => formatValue(v, tipFmt)}
                    style={{ fill: "var(--ink-2)", fontSize: 11.5, fontWeight: 600 }}
                  />
                ) : null}
              </Bar>
            ))}
          </RBarChart>
        </ResponsiveContainer>
      </div>
      <SrDataTable
        caption={p.ariaLabel}
        headers={[p.categoryKey, ...p.series.map((s) => s.label)]}
        rows={p.data.map((d) => [formatValue(d[p.categoryKey], cFmt), ...p.series.map((s) => formatValue(d[s.key], vFmt))])}
      />
    </figure>
  );
}
