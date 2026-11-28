"use client";

import type { ReactNode } from "react";
import { cn } from "../ui/cn";
import { formatValue, type ValueFormat } from "../ui/format";

export type LegendItem = { label: string; color: string; shape?: "line" | "rect" | "dot"; value?: string };

/** Legend: swatch mirrors the mark (line for lines, rect for bars/areas). Text stays in ink tokens. */
export function ChartLegend({ items, className }: { items: LegendItem[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-ink-2", className)}>
      {items.map((it) => (
        <li key={it.label} className="inline-flex items-center gap-1.5">
          <Swatch color={it.color} shape={it.shape} />
          <span>{it.label}</span>
          {it.value ? <span className="tabular font-semibold text-ink">{it.value}</span> : null}
        </li>
      ))}
    </ul>
  );
}

export function Swatch({ color, shape = "rect" }: { color: string; shape?: "line" | "rect" | "dot" }) {
  if (shape === "line") return <span aria-hidden className="h-[2px] w-3.5 rounded-full" style={{ background: color }} />;
  if (shape === "dot") return <span aria-hidden className="size-2 rounded-full" style={{ background: color }} />;
  return <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: color }} />;
}

type TooltipRow = { label: string; color: string; value: unknown };

/** Shared tooltip: value leads (strong), series name follows; line keys, not boxes. */
export function TooltipBox({
  title,
  rows,
  format,
  footer,
}: {
  title?: ReactNode;
  rows: TooltipRow[];
  format: ValueFormat;
  footer?: ReactNode;
}) {
  return (
    <div className="min-w-40 rounded-xl border border-line bg-surface px-3 py-2.5 text-[12.5px] shadow-pop">
      {title ? <p className="mb-1.5 text-[12px] font-medium text-ink-3">{title}</p> : null}
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2">
            <span aria-hidden className="h-[2px] w-3 shrink-0 rounded-full" style={{ background: r.color }} />
            <span className="tabular font-semibold text-ink">{formatValue(r.value, format)}</span>
            <span className="truncate text-ink-3">{r.label}</span>
          </li>
        ))}
      </ul>
      {footer ? <div className="mt-1.5 border-t border-line pt-1.5 text-ink-3">{footer}</div> : null}
    </div>
  );
}

/** Visually hidden table with the chart's data, so values are never gated behind hover. */
export function SrDataTable({
  caption,
  headers,
  rows,
}: {
  caption: string;
  headers: string[];
  rows: (string | number)[][];
}) {
  // Wrapped in a sr-only div: a <table> ignores width:1px and keeps its content width, which widened phone pages.
  return (
    <div className="sr-only">
    <table>
      <caption>{caption}</caption>
      <thead>
        <tr>
          {headers.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

export const axisTick = { fill: "var(--ink-3)", fontSize: 11.5 } as const;

/** Clean y-axis ticks from 0: steps of 1, 2, 2.5 or 5 x 10^n, so compact labels never round (no "1.4M" for 1.35M). */
export function niceTicks(max: number, target = 4): number[] | undefined {
  if (!Number.isFinite(max) || max <= 0) return undefined;
  const raw = max / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const ticks: number[] = [];
  for (let v = 0; v < max + step * 0.999; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

/** Largest value across series (summed per row when stacked). Returns NaN if any value is negative. */
export function dataMax(data: Record<string, unknown>[], keys: string[], stacked?: boolean): number {
  let max = 0;
  for (const row of data) {
    const vals = keys.map((k) => Number(row[k]) || 0);
    if (vals.some((v) => v < 0)) return Number.NaN;
    const m = stacked ? vals.reduce((a, b) => a + b, 0) : Math.max(0, ...vals);
    if (m > max) max = m;
  }
  return max;
}
