import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "./cn";
import { formatDelta, formatPoints, formatValue, type ValueFormat } from "./format";

export type StatDelta = {
  /** Change as a ratio (0.12 = +12%) or, with kind "points", a ratio difference (0.021 = +2.1 pp). null = no comparison. */
  value: number | null;
  /** Comparison period, e.g. "vs Oct 2026" or "vs prior 30 days". */
  label: string;
  /** Whether an increase is good (revenue) or bad (overdue, costs). Default "up". */
  goodWhen?: "up" | "down";
  kind?: "percent" | "points";
};

type StatTileProps = {
  label: string;
  /** Pre-formatted string, or a number formatted with `format`. */
  value: string | number | null;
  format?: ValueFormat;
  delta?: StatDelta;
  /** Slot for a <Sparkline/> (client chart). */
  sparkline?: ReactNode;
  icon?: ReactNode;
  /** Small secondary line under the value, e.g. "12 invoices". */
  hint?: ReactNode;
  /** Makes the whole tile a link (drill-down). */
  href?: string;
  /** Larger value: the one headline number on a page. */
  hero?: boolean;
  className?: string;
};

export function StatTile({ label, value, format = "text", delta, sparkline, icon, hint, href, hero, className }: StatTileProps) {
  const display = typeof value === "string" ? value : formatValue(value, format);
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-[13px] font-medium text-ink-2">{label}</p>
        {icon ? <span className="text-ink-3 [&>svg]:size-4">{icon}</span> : null}
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p
            className={cn(
              "truncate font-semibold tracking-[-0.025em] text-ink",
              hero ? "text-[44px] leading-[1.05] sm:text-[52px]" : "text-[28px] leading-8",
            )}
          >
            {display}
          </p>
          {delta || hint ? (
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
              {delta ? <DeltaPill delta={delta} /> : null}
              {delta ? <span className="text-ink-3">{delta.label}</span> : null}
              {hint ? <span className="text-ink-3">{hint}</span> : null}
            </div>
          ) : null}
        </div>
        {sparkline ? <div className="h-10 w-24 shrink-0 sm:w-28">{sparkline}</div> : null}
      </div>
    </>
  );
  const classes = cn(
    "group relative block min-w-0 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-card",
    href && "transition-[box-shadow,border-color] hover:border-line-strong hover:shadow-pop",
    className,
  );
  return href ? (
    <Link href={href} className={classes}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}

/** Signed change with direction arrow, coloured by whether the direction is good. */
export function DeltaPill({ delta }: { delta: StatDelta }) {
  const v = delta.value;
  if (v === null || !Number.isFinite(v)) {
    return <span className="inline-flex items-center rounded-md bg-surface-3 px-1.5 py-0.5 font-medium text-ink-3">n/a</span>;
  }
  const text = delta.kind === "points" ? formatPoints(v) : formatDelta(v);
  const flat = text === "0%" || text === "0 pp";
  const up = v > 0;
  const good = flat ? null : (delta.goodWhen ?? "up") === "up" ? up : !up;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold tabular",
        good === null && "bg-surface-3 text-ink-2",
        good === true && "bg-success-soft text-success",
        good === false && "bg-danger-soft text-danger",
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      <span>{text}</span>
      <span className="sr-only">{good === null ? "(no change)" : good ? "(favourable)" : "(unfavourable)"}</span>
    </span>
  );
}
