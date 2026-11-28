// Small pure helpers shared by the CEO pages (server components).

export type SearchParams = Record<string, string | string[] | undefined>;

/** First value of a search param, or undefined. */
export function param(sp: SearchParams, key: string): string | undefined {
  const v = sp[key];
  const s = Array.isArray(v) ? v[0] : v;
  return s === undefined || s === "" ? undefined : s;
}

/** Positive integer page number from ?page= (default 1). */
export function pageParam(sp: SearchParams, key = "page"): number {
  const n = Number(param(sp, key));
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** Value only if it is one of the allowed options. */
export function oneOf<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

/** Rebuild a query string from the current params with overrides (undefined/"" removes a key). */
export function withParams(path: string, sp: SearchParams, overrides: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    const s = Array.isArray(v) ? v[0] : v;
    if (s !== undefined && s !== "") q.set(k, s);
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined || v === "") q.delete(k);
    else q.set(k, String(v));
  }
  const qs = q.toString();
  return qs ? `${path}?${qs}` : path;
}

/** "YYYY-MM-DD" shifted by whole years (29 Feb -> 28 Feb). */
export function shiftYears(d: string, years: number): string {
  const [y, m, day] = d.split("-").map(Number);
  const last = new Date(Date.UTC(y + years, m, 0)).getUTCDate();
  return `${y + years}-${String(m).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/** First day of the month of an ISO date. */
export function monthStart(d: string): string {
  return `${d.slice(0, 7)}-01`;
}

/** Title-case a snake/kebab status like "waiting_stock" -> "Waiting stock". */
export function humanize(s: string | null | undefined): string {
  if (!s) return "–";
  const t = s.replace(/[_-]+/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}

/** Shorten a long category label for chart axes (full text stays in the table view and tooltip-free contexts). */
export function clip(s: string, max = 24): string {
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}
