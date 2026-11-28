"use client";

import { useMemo } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { cn } from "../ui/cn";
import { formatPercent, formatValue, type ValueFormat } from "../ui/format";
import { MUTED, slotColor } from "./palette";
import { SrDataTable, Swatch, TooltipBox } from "./parts";

export type DonutDatum = { name: string; value: number; /** Stable 1..8 slot for this entity. Defaults to rank position. */ slot?: number };

type DonutProps = {
  data: DonutDatum[];
  valueFormat?: ValueFormat;
  /** Label in the hole, e.g. "Total". */
  centerLabel?: string;
  /** Value in the hole; defaults to the total. */
  centerValue?: string;
  /** Segments beyond this fold into "Other". Default 6 (part-to-whole stops reading past ~6). */
  maxSegments?: number;
  size?: number;
  /** Legend beside (default) or below the ring. */
  legendPosition?: "side" | "bottom";
  ariaLabel: string;
  className?: string;
};

/** Part-to-whole at a glance (<= 6 parts). Legend lists every part with its value and share. */
export function DonutChart({
  data,
  valueFormat = "number",
  centerLabel = "Total",
  centerValue,
  maxSegments = 6,
  size = 200,
  legendPosition = "side",
  ariaLabel,
  className,
}: DonutProps) {
  const { parts, total } = useMemo(() => {
    const positive = data.filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
    const total = positive.reduce((a, d) => a + d.value, 0);
    let parts = positive.map((d, i) => ({ ...d, color: slotColor(d.slot ?? i + 1) }));
    if (parts.length > maxSegments) {
      const head = parts.slice(0, maxSegments - 1);
      const tail = parts.slice(maxSegments - 1);
      parts = [...head, { name: `Other (${tail.length})`, value: tail.reduce((a, d) => a + d.value, 0), color: MUTED }];
    }
    return { parts, total };
  }, [data, maxSegments]);

  const compactFmt: ValueFormat = valueFormat === "aed" || valueFormat === "aedExact" ? "aedCompact" : valueFormat === "number" ? "compact" : valueFormat;

  return (
    <figure
      className={cn("m-0 flex min-w-0 gap-6", legendPosition === "side" ? "flex-col items-center sm:flex-row" : "flex-col items-center", className)}
      aria-label={ariaLabel}
      role="figure"
    >
      <div className="relative shrink-0" style={{ width: size, height: size }} aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip
              content={(tp) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const { active, payload } = tp as any;
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as (typeof parts)[number];
                return (
                  <TooltipBox
                    rows={[{ label: d.name, color: d.color, value: d.value }]}
                    format={valueFormat}
                    footer={`${formatPercent(total ? d.value / total : null)} of total`}
                  />
                );
              }}
            />
            <Pie
              data={parts}
              dataKey="value"
              nameKey="name"
              innerRadius="70%"
              outerRadius="100%"
              paddingAngle={parts.length > 1 ? 1.5 : 0}
              cornerRadius={3}
              stroke="var(--surface)"
              strokeWidth={2}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
            >
              {parts.map((p) => (
                <Cell key={p.name} fill={p.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11.5px] font-medium uppercase tracking-[0.08em] text-ink-3">{centerLabel}</span>
          <span className="mt-0.5 text-[20px] font-semibold tracking-[-0.02em] text-ink">{centerValue ?? formatValue(total, compactFmt)}</span>
        </div>
      </div>
      <ul className={cn("w-full min-w-0 space-y-2.5 text-[13px]", legendPosition === "side" && "sm:flex-1")}>
        {parts.map((p) => (
          <li key={p.name} className="flex items-center gap-2.5">
            <Swatch color={p.color} />
            <span className="min-w-0 flex-1 truncate text-ink-2">{p.name}</span>
            <span className="tabular font-semibold text-ink">{formatValue(p.value, compactFmt)}</span>
            <span className="tabular w-12 text-right text-ink-3">{formatPercent(total ? p.value / total : null, 0)}</span>
          </li>
        ))}
      </ul>
      <SrDataTable
        caption={ariaLabel}
        headers={["Segment", "Value", "Share"]}
        rows={parts.map((p) => [p.name, formatValue(p.value, valueFormat), formatPercent(total ? p.value / total : null)])}
      />
    </figure>
  );
}
