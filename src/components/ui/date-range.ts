/**
 * Date-range presets resolved against the dataset's "today" (data_as_of), never the wall clock.
 * Pure and shared: server pages use resolveDateRange() to compute the same range the picker shows.
 */

export type DateRangePreset = "7d" | "30d" | "90d" | "mtd" | "qtd" | "ytd" | "12m" | "lastMonth" | "lastYear" | "all" | "custom";

export type DateRange = { preset: DateRangePreset; from: string | null; to: string };

export const DATE_RANGE_PRESETS: { value: Exclude<DateRangePreset, "custom">; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "mtd", label: "Month to date" },
  { value: "qtd", label: "Quarter to date" },
  { value: "ytd", label: "Year to date" },
  { value: "12m", label: "Last 12 months" },
  { value: "lastMonth", label: "Last month" },
  { value: "lastYear", label: "Last year" },
  { value: "all", label: "All time" },
];

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function parse(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function addDays(d: Date, n: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n));
}

/**
 * Inclusive range [from, to] for a preset, relative to asOf ("YYYY-MM-DD").
 * "all" returns from = null. "Last 7 days" includes asOf (asOf-6 .. asOf).
 */
export function resolveDateRange(preset: DateRangePreset, asOf: string, custom?: { from?: string | null; to?: string | null }): DateRange {
  const t = parse(asOf);
  const y = t.getUTCFullYear();
  const m = t.getUTCMonth();
  switch (preset) {
    case "7d":
      return { preset, from: iso(addDays(t, -6)), to: asOf };
    case "30d":
      return { preset, from: iso(addDays(t, -29)), to: asOf };
    case "90d":
      return { preset, from: iso(addDays(t, -89)), to: asOf };
    case "mtd":
      return { preset, from: iso(new Date(Date.UTC(y, m, 1))), to: asOf };
    case "qtd":
      return { preset, from: iso(new Date(Date.UTC(y, m - (m % 3), 1))), to: asOf };
    case "ytd":
      return { preset, from: iso(new Date(Date.UTC(y, 0, 1))), to: asOf };
    case "12m":
      return { preset, from: iso(new Date(Date.UTC(y, m - 11, 1))), to: asOf };
    case "lastMonth":
      return { preset, from: iso(new Date(Date.UTC(y, m - 1, 1))), to: iso(new Date(Date.UTC(y, m, 0))) };
    case "lastYear":
      return { preset, from: iso(new Date(Date.UTC(y - 1, 0, 1))), to: iso(new Date(Date.UTC(y - 1, 11, 31))) };
    case "all":
      return { preset, from: null, to: asOf };
    case "custom": {
      const from = custom?.from && /^\d{4}-\d{2}-\d{2}$/.test(custom.from) ? custom.from : null;
      const to = custom?.to && /^\d{4}-\d{2}-\d{2}$/.test(custom.to) ? custom.to : asOf;
      return from && from > to ? { preset, from: to, to: from } : { preset, from, to };
    }
  }
}

/** The equally long period immediately before a range (for "vs previous period" deltas). null for "all". */
export function previousPeriod(range: DateRange): { from: string; to: string } | null {
  if (!range.from) return null;
  const f = parse(range.from);
  const t = parse(range.to);
  const days = Math.round((t.getTime() - f.getTime()) / 86_400_000) + 1;
  return { from: iso(addDays(f, -days)), to: iso(addDays(f, -1)) };
}

/** Read ?range=30d&from=..&to=.. search params into a DateRange (defaults to `fallback`). */
export function dateRangeFromSearchParams(
  params: Record<string, string | string[] | undefined> | URLSearchParams,
  asOf: string,
  fallback: DateRangePreset = "ytd",
): DateRange {
  const get = (k: string) => {
    if (params instanceof URLSearchParams) return params.get(k);
    const v = params[k];
    return Array.isArray(v) ? v[0] : (v ?? null);
  };
  const raw = get("range");
  const valid = DATE_RANGE_PRESETS.some((p) => p.value === raw) || raw === "custom";
  const preset = (valid ? raw : fallback) as DateRangePreset;
  return resolveDateRange(preset, asOf, { from: get("from"), to: get("to") });
}
