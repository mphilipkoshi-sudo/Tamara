import "server-only";

import { and, sql } from "drizzle-orm";
import { assertAccess, type SessionUser } from "@/lib/contracts";
import { getDb, invoices } from "@/lib/db";

// CEO-lane queries that @/lib/data does not provide. Each still calls assertAccess first.

/**
 * Revenue (excl. VAT) for an inclusive date range: SUM(invoice SubTotal) by invoice date.
 * Same definition as the P&L Revenue line (which is this sum per calendar month), so a partial
 * month can be compared like for like (e.g. 1-26 Nov 2026 vs 1-26 Nov 2025).
 */
export async function getRevenueBetween(user: SessionUser, from: string, to: string): Promise<{ revenue: number; invoices: number }> {
  assertAccess(user, "finance");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new Error("Invalid date");
  const db = await getDb();
  const [r] = await db
    .select({ revenue: sql<number>`coalesce(sum(${invoices.subTotal}), 0)`, count: sql<number>`count(*)` })
    .from(invoices)
    .where(and(sql`${invoices.date} >= ${from}`, sql`${invoices.date} <= ${to}`));
  return { revenue: Math.round((Number(r?.revenue) || 0) * 100) / 100, invoices: Number(r?.count) || 0 };
}
