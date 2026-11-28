import "server-only";

import { desc, eq, sql, type SQL } from "drizzle-orm";
import { DATA_AS_OF_FALLBACK, type SessionUser } from "@/lib/contracts";
import { getDb } from "@/lib/db/client";
import { syncRuns } from "@/lib/db/schema";

export { getDb };

/** ISO date 'YYYY-MM-DD'. */
export type IsoDate = string;
/** 'YYYY-MM'. */
export type Month = string;

export interface Page<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

/** Optional inclusive date window. */
export interface DateRange {
  from?: IsoDate;
  to?: IsoDate;
}

/** Round to fils (2 dp) to remove floating-point noise from SUMs of REALs. */
export const r2 = (n: number | null | undefined): number => Math.round((Number(n) || 0) * 100) / 100;
/** Ratio rounded to 4 dp (0.1234 = 12.34%); null when the denominator is 0. */
export const ratio = (num: number, den: number): number | null => (den ? Math.round((num / den) * 10000) / 10000 : null);

export const n = (v: unknown): number => Number(v) || 0;

/** Clamp paging input. */
export function paging(page?: number, pageSize?: number, max = 200) {
  const p = Math.max(1, Math.floor(page ?? 1));
  const s = Math.min(max, Math.max(1, Math.floor(pageSize ?? 25)));
  return { page: p, pageSize: s, offset: (p - 1) * s };
}

export function toPage<T>(rows: T[], total: number, page: number, pageSize: number): Page<T> {
  return { rows, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH = /^\d{4}-\d{2}$/;
export function checkDate(d: string | undefined, name = "date"): string | undefined {
  if (d === undefined || d === "") return undefined;
  if (!ISO_DATE.test(d)) throw new Error(`${name} must be YYYY-MM-DD`);
  return d;
}
export function checkMonth(m: string | undefined, name = "month"): string | undefined {
  if (m === undefined || m === "") return undefined;
  if (!ISO_MONTH.test(m)) throw new Error(`${name} must be YYYY-MM`);
  return m;
}

/** Build `col >= from AND col <= to` conditions for an ISO text column. */
export function rangeConds(col: SQL | import("drizzle-orm").AnyColumn, range?: DateRange): SQL[] {
  const out: SQL[] = [];
  const from = checkDate(range?.from, "from");
  const to = checkDate(range?.to, "to");
  if (from) out.push(sql`${col} >= ${from}`);
  if (to) out.push(sql`${col} <= ${to}`);
  return out;
}

export function monthConds(col: SQL | import("drizzle-orm").AnyColumn, from?: Month, to?: Month): SQL[] {
  const out: SQL[] = [];
  const f = checkMonth(from, "fromMonth");
  const t = checkMonth(to, "toMonth");
  if (f) out.push(sql`${col} >= ${f}`);
  if (t) out.push(sql`${col} <= ${t}`);
  return out;
}

/**
 * CRM row-level policy for account managers (sales users with an ownerId).
 * false (current): every sales user sees the whole CRM; `ownerId` is only an optional filter.
 * true: a sales user with an ownerId is pinned to their own records whatever filter they pass.
 * Chief Architect decides; flip here and every CRM/targets function follows.
 */
export const RESTRICT_ACCOUNT_MANAGERS_TO_OWN_RECORDS = false;

export function effectiveOwnerId(user: SessionUser, requested?: string | null): string | undefined {
  if (RESTRICT_ACCOUNT_MANAGERS_TO_OWN_RECORDS && user.role === "sales" && user.ownerId) return user.ownerId;
  return requested || undefined;
}

let asOfCache: { value: string; at: number } | null = null;

/** "Today" in the data: data_as_of of the latest successful sync, else DATA_AS_OF_FALLBACK. Cached 60s. */
export async function dataAsOf(): Promise<IsoDate> {
  if (asOfCache && Date.now() - asOfCache.at < 60_000) return asOfCache.value;
  const db = await getDb();
  const row = await db
    .select({ d: syncRuns.dataAsOf })
    .from(syncRuns)
    .where(eq(syncRuns.status, "success"))
    .orderBy(desc(syncRuns.id))
    .limit(1);
  const value = row[0]?.d || DATA_AS_OF_FALLBACK;
  asOfCache = { value, at: Date.now() };
  return value;
}

/** Add days to an ISO date (UTC). */
export function addDays(d: IsoDate, days: number): IsoDate {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

export const DEAL_STAGES = [
  { stage: "appointmentscheduled", label: "Appointment scheduled", isOpen: true },
  { stage: "qualifiedtobuy", label: "Qualified to buy", isOpen: true },
  { stage: "presentationscheduled", label: "Presentation scheduled", isOpen: true },
  { stage: "decisionmakerboughtin", label: "Decision maker bought in", isOpen: true },
  { stage: "contractsent", label: "Contract sent", isOpen: true },
  { stage: "closedwon", label: "Closed won", isOpen: false },
  { stage: "closedlost", label: "Closed lost", isOpen: false },
] as const;
export type DealStage = (typeof DEAL_STAGES)[number]["stage"];
