"use client";

import { useId } from "react";
import {
  Area,
  AreaChart as RAreaChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart as RLineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { axisFormat, formatValue, type ValueFormat } from "../ui/format";
import { seriesColor, type SeriesSpec } from "./palette";
import { ChartLegend, SrDataTable, TooltipBox, axisTick, dataMax, niceTicks } from "./parts";

export type Datum = Record<string, string | number | null>;

export type TimeSeriesProps = {
  data: Datum[];
  /** Key holding the x value (e.g. "month" = "2026-11" or "date" = "2026-11-26"). */
  xKey: string;
  /** How x values print on the axis and in the tooltip. Default "monthShort". */
  xFormat?: ValueFormat;
  /** Tooltip title format for x (default: "month" if xFormat is "monthShort", else xFormat). */
  xTooltipFormat?: ValueFormat;
  series: SeriesSpec[];
  /** Format for y values (axis compacts automatically). */
  valueFormat?: ValueFormat;
  height?: number;
  /** Legend shows by default when there are 2+ series. */
  legend?: boolean;
  /** Print the last value of the first series at the line end (selective direct label). Default true for a single series. */
  endLabel?: boolean;
  /** Horizontal reference, e.g. a target. One axis only: it must share the y unit. */
  reference?: { value: number; label: string };
  /** Accessible summary; also the caption of the hidden data table. */
  ariaLabel: string;
};

function common(p: TimeSeriesProps) {
  const xFmt = p.xFormat ?? "monthShort";
  const xTip = p.xTooltipFormat ?? (xFmt === "monthShort" ? "month" : xFmt);
  const vFmt = p.valueFormat ?? "number";
  const colors = p.series.map((s, i) => seriesColor(s, i));
  const showLegend = p.legend ?? p.series.length > 1;
  return { xFmt, xTip, vFmt, colors, showLegend };
}

function Frame({ p, kind, children }: { p: TimeSeriesProps; kind: "line" | "area"; children: React.ReactNode }) {
  const { vFmt, xTip, colors, showLegend } = common(p);
  return (
    <figure className="m-0 w-full min-w-0" aria-label={p.ariaLabel} role="figure">
      {showLegend ? (
        <ChartLegend
          className="mb-3"
          items={p.series.map((s, i) => ({ label: s.label, color: colors[i], shape: kind === "line" ? "line" : "rect" }))}
        />
      ) : null}
      <div style={{ height: p.height ?? 280 }} className="w-full" aria-hidden>
        {children}
      </div>
      <SrDataTable
        caption={p.ariaLabel}
        headers={[p.xKey, ...p.series.map((s) => s.label)]}
        rows={p.data.map((d) => [formatValue(d[p.xKey], xTip), ...p.series.map((s) => formatValue(d[s.key], vFmt))])}
      />
    </figure>
  );
}

function yScale(p: TimeSeriesProps & { stacked?: boolean }) {
  const max = Math.max(dataMax(p.data, p.series.map((s) => s.key), p.stacked), p.reference?.value ?? 0);
  const ticks = niceTicks(max);
  return ticks ? { ticks, domain: [0, ticks[ticks.length - 1]] as [number, number], interval: 0 as const } : {};
}

function endLabelContent(color: string, last: number, vFmt: ValueFormat) {
  return function EndLabel(lp: unknown) {
    const { x, y, index, value } = lp as { x?: number; y?: number; index?: number; value?: unknown };
    if (index !== last || x === undefined || y === undefined) return null;
    return (
      <g>
        <circle cx={x} cy={y} r={4} fill={color} stroke="var(--surface)" strokeWidth={2} />
        <text x={x + 9} y={y + 4} fontSize={12} fontWeight={600} fill="var(--ink)">
          {formatValue(value, vFmt === "aed" || vFmt === "aedExact" ? "aedCompact" : vFmt)}
        </text>
      </g>
    );
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function renderTooltip(p: TimeSeriesProps, tp: any) {
  const { active, payload, label } = tp;
  if (!active || !payload?.length) return null;
  const { vFmt, xTip, colors } = common(p);
  const row = payload[0]?.payload as Datum;
  return (
    <TooltipBox
      title={formatValue(label ?? row?.[p.xKey], xTip)}
      format={vFmt}
      rows={p.series.map((s, i) => ({ label: s.label, color: colors[i], value: row?.[s.key] }))}
    />
  );
}

const margin = { top: 12, right: 16, bottom: 0, left: 0 };

/** Line chart for time series. 2px lines, crosshair tooltip listing every series. */
export function LineChart(p: TimeSeriesProps) {
  const { xFmt, vFmt, colors } = common(p);
  const endLabel = p.endLabel ?? p.series.length === 1;
  const last = p.data.length - 1;
  return (
    <Frame p={p} kind="line">
      <ResponsiveContainer width="100%" height="100%">
        <RLineChart data={p.data} margin={{ ...margin, right: endLabel ? 76 : 16 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis
            dataKey={p.xKey}
            tickFormatter={(v) => formatValue(v, xFmt)}
            tick={axisTick}
            tickLine={false}
            axisLine={{ stroke: "var(--axis)" }}
            minTickGap={16}
            tickMargin={8}
          />
          <YAxis {...yScale(p)} tickFormatter={axisFormat(vFmt)} tick={axisTick} tickLine={false} axisLine={false} width={52} />
          <Tooltip content={(tp) => renderTooltip(p, tp)} cursor={{ stroke: "var(--axis)", strokeWidth: 1 }} />
          {p.reference ? (
            <ReferenceLine
              y={p.reference.value}
              stroke="var(--ink-3)"
              strokeWidth={1}
              label={{ value: p.reference.label, position: "insideTopLeft", fill: "var(--ink-3)", fontSize: 11.5 }}
            />
          ) : null}
          {p.series.map((s, i) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={colors[i]}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={false}
              activeDot={{ r: 4.5, strokeWidth: 2, stroke: "var(--surface)", fill: colors[i] }}
              connectNulls
              isAnimationActive={false}
            >
              {endLabel && i === 0 ? (
                <LabelList dataKey={s.key} content={endLabelContent(colors[i], last, vFmt)} />
              ) : null}
            </Line>
          ))}
        </RLineChart>
      </ResponsiveContainer>
    </Frame>
  );
}

/** Area chart (one series, or stacked parts of a whole). Wash fill ~10-15%, 2px top line. */
export function AreaChart(p: TimeSeriesProps & { stacked?: boolean }) {
  const { xFmt, vFmt, colors } = common(p);
  const gid = useId().replace(/:/g, "");
  const endLabel = (p.endLabel ?? p.series.length === 1) && !p.stacked;
  const last = p.data.length - 1;
  return (
    <Frame p={p} kind="area">
      <ResponsiveContainer width="100%" height="100%">
        <RAreaChart data={p.data} margin={{ ...margin, right: endLabel ? 76 : 16 }}>
          <defs>
            {p.series.map((s, i) => (
              <linearGradient key={s.key} id={`${gid}-${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colors[i]} stopOpacity={p.stacked ? 0.35 : 0.18} />
                <stop offset="100%" stopColor={colors[i]} stopOpacity={p.stacked ? 0.2 : 0.01} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis
            dataKey={p.xKey}
            tickFormatter={(v) => formatValue(v, xFmt)}
            tick={axisTick}
            tickLine={false}
            axisLine={{ stroke: "var(--axis)" }}
            minTickGap={16}
            tickMargin={8}
          />
          <YAxis {...yScale(p)} tickFormatter={axisFormat(vFmt)} tick={axisTick} tickLine={false} axisLine={false} width={52} />
          <Tooltip content={(tp) => renderTooltip(p, tp)} cursor={{ stroke: "var(--axis)", strokeWidth: 1 }} />
          {p.reference ? (
            <ReferenceLine
              y={p.reference.value}
              stroke="var(--ink-3)"
              strokeWidth={1}
              label={{ value: p.reference.label, position: "insideTopLeft", fill: "var(--ink-3)", fontSize: 11.5 }}
            />
          ) : null}
          {p.series.map((s, i) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stackId={p.stacked ? "a" : undefined}
              stroke={colors[i]}
              strokeWidth={2}
              fill={`url(#${gid}-${i})`}
              activeDot={{ r: 4.5, strokeWidth: 2, stroke: "var(--surface)", fill: colors[i] }}
              connectNulls
              isAnimationActive={false}
            >
              {endLabel && i === 0 ? <LabelList dataKey={s.key} content={endLabelContent(colors[i], last, vFmt)} /> : null}
            </Area>
          ))}
        </RAreaChart>
      </ResponsiveContainer>
    </Frame>
  );
}
