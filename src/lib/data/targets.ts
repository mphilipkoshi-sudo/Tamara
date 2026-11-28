import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";
import { assertAccess, type SessionUser } from "@/lib/contracts";
import { deals, owners, salesTargets } from "@/lib/db/schema";
import { type Month, dataAsOf, effectiveOwnerId, getDb, n, r2, ratio } from "./_shared";

// Domain "targets" (CEO + sales). Actual = SUM(amount) of closedwon deals whose close_date falls in the month,
// per deals.owner_id. Targets come from the "sales-targets-2026" sheet (AED, parsed from text to number).

export interface TargetMonthRow {
  ownerId: string;
  ownerName: string;
  team: string | null;
  month: Month;
  targetAed: number;
  actualAed: number;
  wonCount: number;
  /** actual / target; null when target is 0 */
  attainment: number | null;
  /** true for the data_as_of month (still in progress) */
  monthToDate: boolean;
}

export interface TargetsFilter {
  year?: number; // default 2026
  ownerId?: string;
}

/** Per owner per month: target vs actual closed-won. Every (owner, month) in the sheet; sorted owner, month. */
export async function getTargetsVsActual(user: SessionUser, f: TargetsFilter = {}): Promise<TargetMonthRow[]> {
  assertAccess(user, "targets");
  const db = await getDb();
  const year = String(f.year ?? 2026);
  const owner = effectiveOwnerId(user, f.ownerId);
  const asOfMonth = (await dataAsOf()).slice(0, 7);

  const targets = await db
    .select({
      ownerId: salesTargets.ownerId,
      month: salesTargets.month,
      targetAed: salesTargets.targetAed,
      sheetName: salesTargets.ownerName,
      team: salesTargets.team,
      ownerName: owners.name,
    })
    .from(salesTargets)
    .leftJoin(owners, eq(owners.id, salesTargets.ownerId))
    .where(and(sql`substr(${salesTargets.month}, 1, 4) = ${year}`, owner ? eq(salesTargets.ownerId, owner) : undefined))
    .orderBy(asc(salesTargets.ownerId), asc(salesTargets.month));

  const actuals = await db
    .select({
      ownerId: deals.ownerId,
      month: deals.closeMonth,
      amount: sql<number>`coalesce(sum(${deals.amount}), 0)`,
      count: sql<number>`count(*)`,
    })
    .from(deals)
    .where(
      and(
        eq(deals.dealStage, "closedwon"),
        sql`substr(${deals.closeDate}, 1, 4) = ${year}`,
        owner ? eq(deals.ownerId, owner) : undefined,
      ),
    )
    .groupBy(deals.ownerId, deals.closeMonth);
  const act = new Map(actuals.map((a) => [`${a.ownerId}#${a.month}`, a]));

  return targets.map((t) => {
    const a = act.get(`${t.ownerId}#${t.month}`);
    const actual = r2(a?.amount);
    return {
      ownerId: t.ownerId,
      ownerName: t.ownerName ?? t.sheetName ?? t.ownerId,
      team: t.team,
      month: t.month,
      targetAed: r2(t.targetAed),
      actualAed: actual,
      wonCount: n(a?.count),
      attainment: ratio(actual, t.targetAed),
      monthToDate: t.month === asOfMonth,
    };
  });
}

export interface TargetOwnerSummary {
  ownerId: string;
  ownerName: string;
  team: string | null;
  /** Sum of monthly targets Jan..current month (data_as_of month) inclusive */
  targetYtd: number;
  actualYtd: number;
  attainmentYtd: number | null;
  currentMonth: Month;
  currentTarget: number;
  currentActual: number;
  currentAttainment: number | null;
  /** Full-year sheet target (all months present in the sheet) */
  targetFullYear: number;
}

export interface TargetsSummary {
  year: number;
  asOfMonth: Month;
  owners: TargetOwnerSummary[];
  team: Omit<TargetOwnerSummary, "ownerId" | "ownerName" | "team">;
}

/** YTD and current-month attainment per owner + team total. "Current month" = data_as_of month (month to date). */
export async function getTargetsSummary(user: SessionUser, f: TargetsFilter = {}): Promise<TargetsSummary> {
  const rows = await getTargetsVsActual(user, f);
  const year = f.year ?? 2026;
  const asOfMonth = (await dataAsOf()).slice(0, 7);
  const cur = asOfMonth.startsWith(String(year)) ? asOfMonth : `${year}-12`;
  const by = new Map<string, TargetOwnerSummary>();
  for (const r of rows) {
    let s = by.get(r.ownerId);
    if (!s) {
      s = {
        ownerId: r.ownerId,
        ownerName: r.ownerName,
        team: r.team,
        targetYtd: 0,
        actualYtd: 0,
        attainmentYtd: null,
        currentMonth: cur,
        currentTarget: 0,
        currentActual: 0,
        currentAttainment: null,
        targetFullYear: 0,
      };
      by.set(r.ownerId, s);
    }
    s.targetFullYear += r.targetAed;
    if (r.month <= cur) {
      s.targetYtd += r.targetAed;
      s.actualYtd += r.actualAed;
    }
    if (r.month === cur) {
      s.currentTarget = r.targetAed;
      s.currentActual = r.actualAed;
    }
  }
  const list = [...by.values()].map((s) => ({
    ...s,
    targetYtd: r2(s.targetYtd),
    actualYtd: r2(s.actualYtd),
    targetFullYear: r2(s.targetFullYear),
    attainmentYtd: ratio(s.actualYtd, s.targetYtd),
    currentAttainment: ratio(s.currentActual, s.currentTarget),
  }));
  const sum = (k: keyof TargetOwnerSummary) => r2(list.reduce((a, s) => a + (s[k] as number), 0));
  const team = {
    targetYtd: sum("targetYtd"),
    actualYtd: sum("actualYtd"),
    attainmentYtd: null as number | null,
    currentMonth: cur,
    currentTarget: sum("currentTarget"),
    currentActual: sum("currentActual"),
    currentAttainment: null as number | null,
    targetFullYear: sum("targetFullYear"),
  };
  team.attainmentYtd = ratio(team.actualYtd, team.targetYtd);
  team.currentAttainment = ratio(team.currentActual, team.currentTarget);
  return { year, asOfMonth, owners: list.sort((a, b) => (b.attainmentYtd ?? 0) - (a.attainmentYtd ?? 0)), team };
}
