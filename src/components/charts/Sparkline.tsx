"use client";

import { Area, AreaChart, ResponsiveContainer, YAxis } from "recharts";
import { useId } from "react";

type SparklineProps = {
  /** ~12 points, oldest first. */
  data: (number | null)[];
  /** Accessible summary, e.g. "Revenue, last 12 months, rising". */
  ariaLabel: string;
  /** Line colour. Default de-emphasis ink; the last point is marked in the brand colour. */
  color?: string;
  height?: number;
};

/** Tiny trend for a StatTile. No axes; the tile's value and delta carry the numbers. */
export function Sparkline({ data, ariaLabel, color = "var(--ink-3)", height = 40 }: SparklineProps) {
  const gid = useId().replace(/:/g, "");
  const rows = data.map((v, i) => ({ i, v }));
  const last = rows.length - 1;
  return (
    <div role="img" aria-label={ariaLabel} style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 5, right: 5, bottom: 5, left: 2 }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.16} />
              <stop offset="100%" stopColor="var(--brand)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Area
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={1.5}
            fill={`url(#${gid})`}
            isAnimationActive={false}
            connectNulls
            dot={(props: { cx?: number; cy?: number; index?: number }) =>
              props.index === last && props.cx !== undefined && props.cy !== undefined ? (
                <circle key="end" cx={props.cx} cy={props.cy} r={3} fill="var(--brand)" stroke="var(--surface)" strokeWidth={1.5} />
              ) : (
                <g key={props.index} />
              )
            }
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
