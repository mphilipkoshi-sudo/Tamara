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
  return (
    <table className="sr-only">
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
  );
}

export const axisTick = { fill: "var(--ink-3)", fontSize: 11.5 } as const;
