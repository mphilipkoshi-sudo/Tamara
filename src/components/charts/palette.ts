/**
 * Chart colours. Values are CSS variables, so charts follow the light/dark theme with no JS.
 * Slots are a FIXED order validated for colour-vision deficiency. Give each entity a stable slot
 * (e.g. a channel always slot 2) so filtering never repaints survivors. Never generate a 9th hue:
 * fold the tail into "Other" (use MUTED).
 */
export const SERIES_COLORS = [
  "var(--series-1)",
  "var(--series-2)",
  "var(--series-3)",
  "var(--series-4)",
  "var(--series-5)",
  "var(--series-6)",
  "var(--series-7)",
  "var(--series-8)",
] as const;

export const MUTED = "var(--series-muted)";
export const ORDINAL = ["var(--ordinal-1)", "var(--ordinal-2)", "var(--ordinal-3)", "var(--ordinal-4)", "var(--ordinal-5)"] as const;

export const STATUS_COLORS = {
  good: "var(--status-good)",
  warning: "var(--status-warning)",
  serious: "var(--status-serious)",
  critical: "var(--status-critical)",
} as const;

export const CHROME = {
  grid: "var(--grid)",
  axis: "var(--axis)",
  tick: "var(--ink-3)",
  surface: "var(--surface)",
  ink: "var(--ink)",
} as const;

/** Colour for a 1-based slot (1..8). Out-of-range slots get MUTED rather than a cycled hue. */
export function slotColor(slot: number): string {
  return SERIES_COLORS[slot - 1] ?? MUTED;
}

export type SeriesSpec = {
  /** Key in each data row. */
  key: string;
  /** Legend / tooltip name. */
  label: string;
  /** 1..8 categorical slot. Defaults to position + 1. Keep it stable per entity. */
  slot?: number;
  /** Explicit colour override (e.g. MUTED for "Other" or a prior-year comparison). */
  color?: string;
};

export function seriesColor(s: SeriesSpec, index: number): string {
  return s.color ?? slotColor(s.slot ?? index + 1);
}

/** Pick an ordinal step for stage i of n (light -> dark). */
export function ordinalColor(i: number, n: number): string {
  if (n <= 1) return ORDINAL[ORDINAL.length - 1];
  const idx = Math.round((i / (n - 1)) * (ORDINAL.length - 1));
  return ORDINAL[idx];
}
