import { cn } from "./cn";
import { formatPercent } from "./format";

type MeterProps = {
  /** Progress as a ratio of target (0.82 = 82%). Values above 1 show as full with an "over" marker. */
  value: number | null;
  label?: string;
  /** Text on the right, defaults to the percentage. */
  valueLabel?: string;
  /** Colour by attainment thresholds (>= good: success, >= warn: warning, else danger) or a fixed brand fill. */
  tone?: "auto" | "brand";
  thresholds?: { good: number; warn: number };
  size?: "sm" | "md";
  className?: string;
};

/** Progress toward a target (e.g. sales vs target). */
export function Meter({ value, label, valueLabel, tone = "auto", thresholds = { good: 1, warn: 0.8 }, size = "md", className }: MeterProps) {
  const v = value === null || !Number.isFinite(value) ? 0 : value;
  const pct = Math.max(0, Math.min(1, v));
  const fill =
    tone === "brand"
      ? "bg-brand"
      : v >= thresholds.good
        ? "bg-success"
        : v >= thresholds.warn
          ? "bg-[var(--status-warning)]"
          : "bg-danger";
  const track =
    tone === "brand" ? "bg-brand-soft" : v >= thresholds.good ? "bg-success-soft" : v >= thresholds.warn ? "bg-warning-soft" : "bg-danger-soft";
  return (
    <div className={cn("min-w-0", className)}>
      {label || valueLabel !== "" ? (
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
          {label ? <span className="truncate text-ink-2">{label}</span> : <span />}
          <span className="tabular font-semibold text-ink">{valueLabel ?? formatPercent(value)}</span>
        </div>
      ) : null}
      <div
        role="meter"
        aria-label={label ?? "Progress"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(v * 100)}
        className={cn("relative w-full overflow-hidden rounded-full", size === "sm" ? "h-1.5" : "h-2", track)}
      >
        <div className={cn("h-full rounded-full transition-[width] duration-500", fill)} style={{ width: `${pct * 100}%` }} />
      </div>
    </div>
  );
}
