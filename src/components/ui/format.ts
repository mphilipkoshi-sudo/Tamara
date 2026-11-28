/**
 * Formatting helpers. Pure functions, safe on server and client.
 *
 * Conventions
 * - Money is AED. `formatAED` rounds to whole dirhams for display; use `formatAEDExact`
 *   when the figure must be shown to the fil (2 decimals), e.g. invoice lines or chat answers.
 * - Percentages take a RATIO: 0.123 -> "12.3%".
 * - Date-only strings ("2026-11-26") are treated as calendar dates (UTC), so they never shift by timezone.
 * - Timestamps (audit log, sync time) are shown in Dubai time (Asia/Dubai).
 * - Missing values (null / undefined / NaN) render as an en dash "–".
 */

export const DASH = "–";
const MINUS = "−";

type Num = number | null | undefined;

function isNum(n: Num): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

const intFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const fmtCache = new Map<string, Intl.NumberFormat>();
function nf(min: number, max: number): Intl.NumberFormat {
  const k = `${min}-${max}`;
  let f = fmtCache.get(k);
  if (!f) {
    f = new Intl.NumberFormat("en-US", { minimumFractionDigits: min, maximumFractionDigits: max });
    fmtCache.set(k, f);
  }
  return f;
}

/** 1234567.8 -> "1,234,568"; with decimals: formatNumber(3.14159, 2) -> "3.14" */
export function formatNumber(n: Num, decimals = 0): string {
  if (!isNum(n)) return DASH;
  const s = decimals === 0 ? intFmt.format(Math.abs(n)) : nf(decimals, decimals).format(Math.abs(n));
  return (n < 0 && s !== "0" ? MINUS : "") + s;
}

/** Compact number: 950 -> "950", 12_345 -> "12.3K", 1_234_567 -> "1.2M", 2.5e9 -> "2.5B". */
export function formatCompact(n: Num): string {
  if (!isNum(n)) return DASH;
  const abs = Math.abs(n);
  const sign = n < 0 ? MINUS : "";
  const units: [number, string][] = [
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  for (const [div, suffix] of units) {
    if (abs >= div * 0.9995) {
      const v = abs / div;
      const digits = v >= 100 ? 0 : 1;
      return `${sign}${nf(0, digits).format(v)}${suffix}`;
    }
  }
  return sign + nf(0, abs < 10 && abs % 1 !== 0 ? 1 : 0).format(abs);
}

/** "AED 1,234,568" (whole dirhams). */
export function formatAED(n: Num): string {
  if (!isNum(n)) return DASH;
  const s = intFmt.format(Math.abs(Math.round(n)));
  return `${n < 0 && Math.round(n) !== 0 ? MINUS : ""}AED ${s}`;
}

/** "AED 1,234,567.80" (two decimals, exact). */
export function formatAEDExact(n: Num): string {
  if (!isNum(n)) return DASH;
  return `${n < 0 ? MINUS : ""}AED ${nf(2, 2).format(Math.abs(n))}`;
}

/** "AED 1.2M", "AED 845K", "AED 950". */
export function formatAEDCompact(n: Num): string {
  if (!isNum(n)) return DASH;
  const c = formatCompact(Math.abs(n));
  return `${n < 0 ? MINUS : ""}AED ${c}`;
}

/** Ratio to percent: 0.1234 -> "12.3%". */
export function formatPercent(ratio: Num, decimals = 1): string {
  if (!isNum(ratio)) return DASH;
  const v = ratio * 100;
  const s = nf(0, decimals).format(Math.abs(v));
  return `${v < 0 && s !== "0" ? MINUS : ""}${s}%`;
}

/** Signed percent change from a ratio: 0.052 -> "+5.2%", -0.1 -> "−10%". */
export function formatDelta(ratio: Num, decimals = 1): string {
  if (!isNum(ratio)) return DASH;
  const s = formatPercent(Math.abs(ratio), decimals);
  if (s === "0%") return "0%";
  return (ratio > 0 ? "+" : MINUS) + s;
}

/** Signed percentage-point change from a ratio difference: 0.021 -> "+2.1 pp". */
export function formatPoints(ratioDiff: Num, decimals = 1): string {
  if (!isNum(ratioDiff)) return DASH;
  const v = ratioDiff * 100;
  const s = nf(0, decimals).format(Math.abs(v));
  if (s === "0") return "0 pp";
  return `${v > 0 ? "+" : MINUS}${s} pp`;
}

/** (current - previous) / |previous|, or null when there is no meaningful base. */
export function computeDelta(current: Num, previous: Num): number | null {
  if (!isNum(current) || !isNum(previous) || previous === 0) return null;
  return (current - previous) / Math.abs(previous);
}

// ---- Dates ---------------------------------------------------------------

/** Parse "YYYY-MM-DD", "YYYY-MM", ISO timestamp, or Date. Date-only strings become UTC midnight. */
export function toDate(d: string | Date | null | undefined): Date | null {
  if (!d) return null;
  if (d instanceof Date) return Number.isNaN(d.getTime()) ? null : d;
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(d);
  const date = m ? new Date(Date.UTC(+m[1], +m[2] - 1, m[3] ? +m[3] : 1)) : new Date(d);
  return Number.isNaN(date.getTime()) ? null : date;
}

const dFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dShort = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const mFmt = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const mShort = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const dtFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Dubai",
});

/** "26 Nov 2026" */
export function formatDate(d: string | Date | null | undefined): string {
  const x = toDate(d);
  return x ? dFmt.format(x) : DASH;
}
/** "26 Nov" */
export function formatDateShort(d: string | Date | null | undefined): string {
  const x = toDate(d);
  return x ? dShort.format(x) : DASH;
}
/** "Nov 2026" (accepts "2026-11" or a date) */
export function formatMonth(d: string | Date | null | undefined): string {
  const x = toDate(d);
  return x ? mFmt.format(x) : DASH;
}
/** "Nov" for chart axes; "Nov ’26" when withYear. */
export function formatMonthShort(d: string | Date | null | undefined, withYear = false): string {
  const x = toDate(d);
  if (!x) return DASH;
  return withYear ? `${mShort.format(x)} ’${String(x.getUTCFullYear()).slice(2)}` : mShort.format(x);
}
/** "26 Nov 2026, 14:05" in Dubai time (for timestamps such as audit events). */
export function formatDateTime(d: string | Date | null | undefined): string {
  const x = toDate(d);
  return x ? dtFmt.format(x) : DASH;
}
/** "1 Nov – 26 Nov 2026" or "1 Oct 2026 – 26 Nov 2026" across years. */
export function formatDateRange(from: string | Date | null | undefined, to: string | Date | null | undefined): string {
  const a = toDate(from);
  const b = toDate(to);
  if (!a || !b) return DASH;
  if (a.getUTCFullYear() === b.getUTCFullYear()) return `${dShort.format(a)} – ${dFmt.format(b)}`;
  return `${dFmt.format(a)} – ${dFmt.format(b)}`;
}

/** Whole days from `from` to `to` (date-only, UTC). */
export function daysBetween(from: string | Date, to: string | Date): number {
  const a = toDate(from);
  const b = toDate(to);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

// ---- Format tokens (serialisable; use these across the server -> client boundary) ----

export type ValueFormat =
  | "aed"
  | "aedCompact"
  | "aedExact"
  | "number"
  | "number1"
  | "compact"
  | "percent"
  | "delta"
  | "date"
  | "dateShort"
  | "month"
  | "monthShort"
  | "datetime"
  | "text";

export function formatValue(value: unknown, format: ValueFormat = "text"): string {
  if (value === null || value === undefined || value === "") return DASH;
  switch (format) {
    case "aed":
      return formatAED(Number(value));
    case "aedCompact":
      return formatAEDCompact(Number(value));
    case "aedExact":
      return formatAEDExact(Number(value));
    case "number":
      return formatNumber(Number(value));
    case "number1":
      return formatNumber(Number(value), 1);
    case "compact":
      return formatCompact(Number(value));
    case "percent":
      return formatPercent(Number(value));
    case "delta":
      return formatDelta(Number(value));
    case "date":
      return formatDate(value as string);
    case "dateShort":
      return formatDateShort(value as string);
    case "month":
      return formatMonth(value as string);
    case "monthShort":
      return formatMonthShort(value as string);
    case "datetime":
      return formatDateTime(value as string);
    default:
      return String(value);
  }
}

/** Formats whose values are numbers (right-aligned, tabular). */
export function isNumericFormat(format: ValueFormat | undefined): boolean {
  return (
    format === "aed" ||
    format === "aedCompact" ||
    format === "aedExact" ||
    format === "number" ||
    format === "number1" ||
    format === "compact" ||
    format === "percent" ||
    format === "delta"
  );
}

/** Axis-tick formatter for a value format: compact for money/number axes. */
export function axisFormat(format: ValueFormat | undefined): (v: unknown) => string {
  return (v) => {
    const n = Number(v);
    switch (format) {
      case "aed":
      case "aedExact":
      case "aedCompact":
        return Math.abs(n) >= 10_000 ? formatCompact(n) : formatNumber(n);
      case "number":
      case "number1":
      case "compact":
        return Math.abs(n) >= 10_000 ? formatCompact(n) : formatNumber(n);
      case "percent":
        return formatPercent(n, 0);
      case "delta":
        return formatDelta(n, 0);
      default:
        return formatValue(v, format);
    }
  };
}
