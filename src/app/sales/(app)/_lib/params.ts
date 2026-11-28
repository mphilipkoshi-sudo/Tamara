// Helpers for reading URL search params in the Sales pages (pure, no data access).

export type SearchParams = Record<string, string | string[] | undefined>;

export function param(sp: SearchParams, key: string): string | undefined {
  const v = sp[key];
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s.trim() : undefined;
}

/** Positive integer page number (default 1). */
export function pageParam(sp: SearchParams): number {
  const n = Number(param(sp, "page"));
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

/** Only accept a value from an allow-list. */
export function oneOf<T extends string>(sp: SearchParams, key: string, allowed: readonly T[]): T | undefined {
  const v = param(sp, key);
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
}

/** Plain string record of the current params (for building pager links). */
export function flatParams(sp: SearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) {
    const s = Array.isArray(v) ? v[0] : v;
    if (s) out[k] = s;
  }
  return out;
}

/** Days remaining in the month after `asOf` (YYYY-MM-DD), excluding asOf itself. */
export function daysLeftInMonth(asOf: string): number {
  const [y, m, d] = asOf.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Math.max(0, last - d);
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
