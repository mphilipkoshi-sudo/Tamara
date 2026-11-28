import "server-only";

import { cache } from "react";
import { canAccess, ROLE_DOMAINS, type SessionUser } from "@/lib/contracts";
import {
  getDataAsOf,
  getMarketingByCampaign,
  getOrdersWaitingStock,
  getStockBelowReorder,
  getTargetsSummary,
  listDeals,
  listInvoices,
  listOpenOrders,
  type DealRow,
  type InvoiceRow,
} from "@/lib/data";
import {
  addDays,
  campaignCplAlerts,
  countAlerts,
  CPL_WINDOW_DAYS,
  dealAlerts,
  filterAlertsForRole,
  lateOrderAlerts,
  linksFor,
  lowStockAlerts,
  overdueReceivablesAlerts,
  sortAlerts,
  targetPaceAlerts,
  waitingStockAlerts,
  type Alert,
  type AlertCategory,
  type AlertCounts,
} from "./rules";

export * from "./rules";

export interface AlertReport {
  asOf: string;
  alerts: Alert[];
  counts: AlertCounts;
  /** Categories whose source query failed (the rest still render). */
  failed: AlertCategory[];
}

async function allPages<T>(fetch: (page: number) => Promise<{ rows: T[]; pageCount: number }>, maxPages = 100): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const p = await fetch(page);
    out.push(...p.rows);
    if (page >= p.pageCount) break;
  }
  return out;
}

async function build(user: SessionUser, ownerId: string | undefined): Promise<AlertReport> {
  const asOf = await getDataAsOf();
  const portal = linksFor(user.role);
  const tasks: { category: AlertCategory; run: () => Promise<Alert[]> }[] = [];

  // Only fetch what the role may read: a sales user never triggers finance/erp/marketing queries.
  if (canAccess(user.role, "finance")) {
    tasks.push({
      category: "receivables",
      run: async () => {
        const rows: InvoiceRow[] = await allPages((page) => listInvoices(user, { status: "overdue", page, pageSize: 200 }));
        return overdueReceivablesAlerts(
          rows.map((r) => ({
            invoiceNumber: r.invoiceNumber,
            contactId: r.contactId,
            contactName: r.contactName,
            dueDate: r.dueDate,
            amountDue: r.amountDue,
            daysOverdue: r.daysOverdue ?? 0,
          })),
        );
      },
    });
  }
  if (canAccess(user.role, "erp")) {
    tasks.push({
      category: "inventory",
      run: async () => {
        const [stock, waiting] = await Promise.all([getStockBelowReorder(user), getOrdersWaitingStock(user)]);
        return lowStockAlerts(stock, new Map(waiting.map((w) => [w.sku, w.orders])));
      },
    });
    tasks.push({
      category: "orders",
      run: async () => {
        const [waiting, open] = await Promise.all([getOrdersWaitingStock(user), listOpenOrders(user)]);
        return [...waitingStockAlerts(waiting), ...lateOrderAlerts(open)];
      },
    });
  }
  if (canAccess(user.role, "crm")) {
    tasks.push({
      category: "pipeline",
      run: async () => {
        const rows: DealRow[] = await allPages((page) => listDeals(user, { status: "open", ownerId, page, pageSize: 200 }));
        return dealAlerts(rows, asOf);
      },
    });
  }
  if (canAccess(user.role, "targets")) {
    tasks.push({
      category: "targets",
      run: async () => {
        const s = await getTargetsSummary(user, { year: Number(asOf.slice(0, 4)), ownerId });
        return targetPaceAlerts(s.owners, asOf, portal);
      },
    });
  }
  if (canAccess(user.role, "marketing")) {
    tasks.push({
      category: "marketing",
      run: async () => {
        const window = { from: addDays(asOf, -(CPL_WINDOW_DAYS - 1)), to: asOf };
        const rows = await getMarketingByCampaign(user, window);
        return campaignCplAlerts(rows, window);
      },
    });
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.run()));
  const failed: AlertCategory[] = [];
  const alerts: Alert[] = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") alerts.push(...r.value);
    else {
      failed.push(tasks[i]!.category);
      console.error("[alerts] rule failed", tasks[i]!.category, r.reason);
    }
  });
  const visible = sortAlerts(filterAlertsForRole(alerts, ROLE_DOMAINS[user.role]));
  return { asOf, alerts: visible, counts: countAlerts(visible), failed };
}

const cachedReport = cache((user: SessionUser, ownerId: string | undefined) => build(user, ownerId));

/** Full report (alerts sorted most severe first, counts, failed sources). Cached per request. */
export async function getAlertReport(user: SessionUser, opts: { ownerId?: string } = {}): Promise<AlertReport> {
  return cachedReport(user, opts.ownerId || undefined);
}

/** Role-aware alerts: sales users only ever get pipeline and targets alerts. */
export async function getAlerts(user: SessionUser, opts: { ownerId?: string } = {}): Promise<Alert[]> {
  return (await getAlertReport(user, opts)).alerts;
}
