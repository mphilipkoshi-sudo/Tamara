"use client";

import { ChevronRight } from "lucide-react";
import { cn } from "../ui/cn";
import { formatNumber, formatPercent, formatValue, type ValueFormat } from "../ui/format";
import { ordinalColor } from "./palette";

export type FunnelStage = {
  name: string;
  /** Count of deals in (or reaching) the stage. */
  count: number;
  /** Optional money value of the stage (e.g. pipeline AED). */
  amount?: number;
};

type FunnelProps = {
  stages: FunnelStage[];
  /** Format for `amount`. Default "aedCompact". */
  amountFormat?: ValueFormat;
  /** Show stage-to-stage conversion. Default true. Turn off when stages are not cumulative. */
  showConversion?: boolean;
  /** Bar width encodes "count" (default) or "amount". */
  measure?: "count" | "amount";
  ariaLabel: string;
  className?: string;
};

/**
 * Deal-stage funnel as horizontal bars on an ordinal (one-hue, light->dark) ramp.
 * Bars are easier to compare than trapezoids; every stage prints its count, amount and conversion.
 */
export function FunnelChart({ stages, amountFormat = "aedCompact", showConversion = true, measure = "count", ariaLabel, className }: FunnelProps) {
  const metric = (s: FunnelStage) => (measure === "amount" ? (s.amount ?? 0) : s.count);
  const max = Math.max(1, ...stages.map(metric));
  return (
    <figure className={cn("m-0 min-w-0", className)} aria-label={ariaLabel} role="figure">
      <ol className="space-y-2.5">
        {stages.map((s, i) => {
          const w = (metric(s) / max) * 100;
          const prev = stages[i - 1];
          const conv = prev && prev.count > 0 ? s.count / prev.count : null;
          return (
            <li key={s.name}>
              {showConversion && i > 0 ? (
                <div className="mb-1 flex items-center gap-1 pl-1 text-[11.5px] text-ink-3">
                  <ChevronRight className="size-3 rotate-90" aria-hidden />
                  <span className="tabular">{formatPercent(conv, 0)}</span>
                  <span>from {prev.name}</span>
                </div>
              ) : null}
              <div className="grid grid-cols-[minmax(6rem,9rem)_1fr] items-center gap-3 sm:grid-cols-[10rem_1fr]">
                <span className="truncate text-[13px] font-medium text-ink-2" title={s.name}>
                  {s.name}
                </span>
                <div className="flex min-w-0 items-center gap-3">
                  <div className="h-6 min-w-0 flex-1 rounded-[4px] bg-surface-3/60">
                    <div
                      className="h-full rounded-[4px] transition-[width] duration-500"
                      style={{ width: `${Math.max(w, metric(s) > 0 ? 1.5 : 0)}%`, background: ordinalColor(i, stages.length) }}
                      title={`${s.name}: ${formatNumber(s.count)} deals${s.amount !== undefined ? `, ${formatValue(s.amount, amountFormat)}` : ""}`}
                    />
                  </div>
                  <span className="w-[7.5rem] shrink-0 text-right text-[12.5px] sm:w-36">
                    <span className="tabular font-semibold text-ink">{formatNumber(s.count)}</span>
                    {s.amount !== undefined ? <span className="tabular text-ink-3"> · {formatValue(s.amount, amountFormat)}</span> : null}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <figcaption className="sr-only">{ariaLabel}</figcaption>
    </figure>
  );
}
