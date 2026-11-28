// Pure alert rules: plain inputs in, typed alerts out. No DB, no "server-only", relative imports only,
// so Vitest can run them without a config. `getAlerts` (./index.ts) feeds them from the query layer.
import type { Domain, Role } from "../contracts";
import { formatAED } from "../../components/ui/format";

export type AlertSeverity = "critical" | "warning" | "info";
export type AlertCategory = "receivables" | "inventory" | "orders" | "pipeline" | "targets" | "marketing";

export interface Alert {
  /** Stable id, e.g. "receivables:CUS-0044". */
  id: string;
  severity: AlertSeverity;
  category: AlertCategory;
  /** Domain the underlying data belongs to; used for role filtering. */
  domain: Domain;
  title: string;
  detail: string;
  /** AED at stake (exact, 2 dp), or null when the alert is not about money. */
  amount: number | null;
  /** Page that shows the underlying records, already role-appropriate. */
  link: string | null;
  /** Optional: the record or person the alert is about (customer, SKU, deal, owner, campaign). */
  subject?: string | null;
  /** Optional: the key date behind the alert (oldest due date, promised date, ...). */
  date?: string | null;
}

export const SEVERITY_ORDER: Record<AlertSeverity, number> = { critical: 0, warning: 1, info: 2 };

export const CATEGORY_META: Record<AlertCategory, { label: string; domain: Domain }> = {
  receivables: { label: "Receivables", domain: "finance" },
  inventory: { label: "Inventory", domain: "erp" },
  orders: { label: "Orders and delivery", domain: "erp" },
  pipeline: { label: "Pipeline", domain: "crm" },
  targets: { label: "Sales targets", domain: "targets" },
  marketing: { label: "Marketing", domain: "marketing" },
};

// ---------------------------------------------------------------------------------------------------------
// Thresholds (named so they can be tuned and quoted in the UI).

/** An overdue invoice older than this many days past due is "long overdue". */
export const LONG_OVERDUE_DAYS = 60;
/** A customer whose long-overdue balance reaches this amount is critical. */
export const LARGE_OVERDUE_AED = 50_000;
/** A customer with at least this much overdue (any age) is a warning even when nothing is long overdue. */
export const OVERDUE_WARNING_AED = 25_000;
/** An open order this many days past its promised date is critical (1+ day is a warning). */
export const LATE_ORDER_CRITICAL_DAYS = 14;
/** An open deal older than this (days since created, relative to data_as_of) is "stuck". */
export const STUCK_DEAL_DAYS = 30;
/** ... and critical beyond this. */
export const STUCK_DEAL_CRITICAL_DAYS = 60;
/** Account manager pace: month-to-date actual below this share of the pro-rated month target. */
export const TARGET_PACE_WARNING = 0.7;
/** ... and critical below this share. */
export const TARGET_PACE_CRITICAL = 0.4;
/** Campaign CPL at or above this multiple of the window's average CPL is a warning. */
export const CPL_WARNING_MULTIPLE = 2;
/** ... and critical at or above this multiple. */
export const CPL_CRITICAL_MULTIPLE = 4;
/** Campaigns spending less than this in the window are ignored by the CPL rule (too little data). */
export const CPL_MIN_SPEND_AED = 1_000;
/** CPL is judged over this many days ending at data_as_of. */
export const CPL_WINDOW_DAYS = 30;

// ---------------------------------------------------------------------------------------------------------
// Helpers

const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** Whole dirhams in text; the exact amount (2 dp) is in `Alert.amount`. */
const aed = (n: number) => formatAED(n);

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** Whole days from a to b (ISO dates, UTC). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b.slice(0, 10)}T00:00:00Z`) - Date.parse(`${a.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
}

export function addDays(d: string, days: number): string {
  const t = new Date(`${d.slice(0, 10)}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

/** Sort: severity, then amount desc, then title. */
export function sortAlerts(alerts: Alert[]): Alert[] {
  return [...alerts].sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      (b.amount ?? -1) - (a.amount ?? -1) ||
      a.title.localeCompare(b.title),
  );
}

/** Keep only alerts whose domain the role may read (defence in depth; getAlerts never fetches them). */
export function filterAlertsForRole(alerts: Alert[], allowed: readonly Domain[]): Alert[] {
  return alerts.filter((a) => allowed.includes(a.domain));
}

export interface AlertCounts {
  total: number;
  bySeverity: Record<AlertSeverity, number>;
  byCategory: Partial<Record<AlertCategory, number>>;
}

export function countAlerts(alerts: Alert[]): AlertCounts {
  const out: AlertCounts = { total: alerts.length, bySeverity: { critical: 0, warning: 0, info: 0 }, byCategory: {} };
  for (const a of alerts) {
    out.bySeverity[a.severity] += 1;
    out.byCategory[a.category] = (out.byCategory[a.category] ?? 0) + 1;
  }
  return out;
}

export type Portal = "ceo" | "sales";
export const linksFor = (role: Role): Portal => (role === "ceo" ? "ceo" : "sales");

// ---------------------------------------------------------------------------------------------------------
// Rule 1: overdue receivables, per customer, with aging.

export interface OverdueInvoiceInput {
  invoiceNumber: string | null;
  contactId: string | null;
  contactName: string | null;
  dueDate: string;
  amountDue: number;
  /** asOf - dueDate (whole days, > 0 for overdue invoices) */
  daysOverdue: number;
}

export function overdueReceivablesAlerts(invoices: OverdueInvoiceInput[]): Alert[] {
  const overdue = invoices.filter((i) => i.daysOverdue > 0 && i.amountDue > 0);
  if (!overdue.length) return [];
  type Agg = { id: string; name: string; count: number; total: number; long: number; longCount: number; oldest: string; maxDays: number };
  const by = new Map<string, Agg>();
  for (const i of overdue) {
    const key = i.contactId ?? i.contactName ?? "unknown";
    let a = by.get(key);
    if (!a) {
      a = { id: key, name: i.contactName ?? i.contactId ?? "Unknown customer", count: 0, total: 0, long: 0, longCount: 0, oldest: i.dueDate, maxDays: 0 };
      by.set(key, a);
    }
    a.count += 1;
    a.total += i.amountDue;
    if (i.daysOverdue > LONG_OVERDUE_DAYS) {
      a.long += i.amountDue;
      a.longCount += 1;
    }
    if (i.dueDate < a.oldest) a.oldest = i.dueDate;
    a.maxDays = Math.max(a.maxDays, i.daysOverdue);
  }

  const alerts: Alert[] = [];
  let total = 0;
  let longTotal = 0;
  for (const a of by.values()) {
    total += a.total;
    longTotal += a.long;
    const severity: AlertSeverity =
      a.long >= LARGE_OVERDUE_AED ? "critical" : a.long > 0 || a.total >= OVERDUE_WARNING_AED ? "warning" : "info";
    const parts = [`${plural(a.count, "overdue invoice")} totalling ${aed(a.total)}`, `oldest ${a.maxDays} days past due`];
    if (a.longCount) parts.push(`${aed(a.long)} is over ${LONG_OVERDUE_DAYS} days`);
    alerts.push({
      id: `receivables:${a.id}`,
      severity,
      category: "receivables",
      domain: "finance",
      title: a.long >= LARGE_OVERDUE_AED ? `Large long-overdue balance: ${a.name}` : `Overdue: ${a.name}`,
      detail: parts.join("; ") + ".",
      amount: r2(a.total),
      link: "/ceo/finance",
      subject: a.name,
      date: a.oldest,
    });
  }
  // One roll-up so the total is visible even when the list is filtered.
  alerts.push({
    id: "receivables:total",
    severity: longTotal >= LARGE_OVERDUE_AED ? "critical" : "warning",
    category: "receivables",
    domain: "finance",
    title: `${aed(total)} overdue across ${plural(by.size, "customer")}`,
    detail: `${plural(overdue.length, "invoice")} past due; ${aed(longTotal)} of it is more than ${LONG_OVERDUE_DAYS} days past due.`,
    amount: r2(total),
    link: "/ceo/finance",
    subject: null,
  });
  return alerts;
}

// ---------------------------------------------------------------------------------------------------------
// Rule 2: products at or below reorder level.

export interface StockInput {
  sku: string;
  name: string;
  onHand: number;
  reorderLevel: number;
  shortfall: number;
  unitCostAed: number;
  /** open PO quantity (lines with quantity > 0) */
  incomingQty: number;
  nextIncomingDate: string | null;
}

/** Below reorder and nothing incoming: critical when out of stock or orders are waiting on it, else warning.
 *  Below reorder with stock incoming: info (it is being handled). */
export function lowStockAlerts(stock: StockInput[], waitingBySku: Map<string, number> = new Map()): Alert[] {
  const out: Alert[] = [];
  for (const s of stock) {
    if (s.onHand > s.reorderLevel) continue;
    const waiting = waitingBySku.get(s.sku) ?? 0;
    const reorderValue = r2(Math.max(0, s.reorderLevel - s.onHand) * s.unitCostAed);
    if (s.incomingQty <= 0) {
      out.push({
        id: `inventory:${s.sku}`,
        severity: s.onHand <= 0 || waiting > 0 ? "critical" : "warning",
        category: "inventory",
        domain: "erp",
        title: `${s.name} (${s.sku}) below reorder level, nothing on order`,
        detail:
          `${plural(s.onHand, "unit")} on hand against a reorder level of ${s.reorderLevel}; no open purchase order.` +
          (waiting ? ` ${plural(waiting, "sales order")} waiting for it.` : ""),
        amount: reorderValue,
        link: "/ceo/operations",
        subject: s.sku,
      });
    } else {
      out.push({
        id: `inventory:${s.sku}`,
        severity: "info",
        category: "inventory",
        domain: "erp",
        title: `${s.name} (${s.sku}) below reorder level, restock on order`,
        detail:
          `${plural(s.onHand, "unit")} on hand (reorder level ${s.reorderLevel}); ${plural(s.incomingQty, "unit")} incoming` +
          (s.nextIncomingDate ? `, first due ${s.nextIncomingDate}.` : ".") +
          (waiting ? ` ${plural(waiting, "sales order")} waiting for it.` : ""),
        amount: reorderValue,
        link: "/ceo/operations",
        subject: s.sku,
        date: s.nextIncomingDate,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Rule 3: sales orders waiting for stock, and open orders past their promised date.

export interface WaitingStockInput {
  sku: string;
  productName: string | null;
  orders: number;
  quantity: number;
  lineAmountAed: number;
  onHand: number | null;
  incomingQty: number;
  nextIncomingDate: string | null;
}

export function waitingStockAlerts(rows: WaitingStockInput[]): Alert[] {
  return rows.map((r) => {
    const available = (r.onHand ?? 0) + r.incomingQty;
    const covered = available >= r.quantity;
    const name = r.productName ?? r.sku;
    return {
      id: `orders:waiting:${r.sku}`,
      severity: covered ? "warning" : "critical",
      category: "orders",
      domain: "erp",
      title: `${plural(r.orders, "order")} waiting for ${name} (${r.sku})`,
      detail:
        `${plural(r.quantity, "unit")} needed; ${r.onHand ?? 0} on hand, ${r.incomingQty} incoming` +
        (r.nextIncomingDate ? ` (first due ${r.nextIncomingDate})` : "") +
        (covered ? "." : `. Short by ${(r.quantity - available).toLocaleString("en-US")} even after incoming stock.`),
      amount: r2(r.lineAmountAed),
      link: "/ceo/operations",
      subject: r.sku,
      date: r.nextIncomingDate,
    } satisfies Alert;
  });
}

export interface OpenOrderInput {
  id: string;
  customerName: string | null;
  promisedDate: string | null;
  status: string;
  amountTotalAed: number;
  /** asOf - promised (negative = not yet due) */
  daysLate: number;
}

export function lateOrderAlerts(orders: OpenOrderInput[]): Alert[] {
  return orders
    .filter((o) => o.status !== "delivered" && o.promisedDate && o.daysLate > 0)
    .map((o) => ({
      id: `orders:late:${o.id}`,
      severity: o.daysLate > LATE_ORDER_CRITICAL_DAYS ? "critical" : "warning",
      category: "orders",
      domain: "erp",
      title: `${o.id} is ${plural(o.daysLate, "day")} late${o.customerName ? ` for ${o.customerName}` : ""}`,
      detail: `Promised ${o.promisedDate}, still ${o.status === "waiting_stock" ? "waiting for stock" : "not delivered"}.`,
      amount: r2(o.amountTotalAed),
      link: "/ceo/operations",
      subject: o.customerName,
      date: o.promisedDate,
    }));
}

// ---------------------------------------------------------------------------------------------------------
// Rule 4: deals stuck or past their close date.

export interface OpenDealInput {
  id: string;
  dealName: string;
  amount: number;
  stageLabel: string;
  isOpen: boolean;
  closeDate: string | null;
  createdAt: string | null;
  ownerName: string | null;
  companyName: string | null;
}

/**
 * The CRM keeps no stage history, so "stuck in a stage" is measured as days since the deal was created
 * (relative to data_as_of) while it is still open. A close date in the past on an open deal is critical.
 */
export function dealAlerts(deals: OpenDealInput[], asOf: string): Alert[] {
  const out: Alert[] = [];
  for (const d of deals) {
    if (!d.isOpen) continue;
    // Deal detail lives in the sales portal; the CEO may open it there (preview access).
    const link = `/sales/deals/${encodeURIComponent(d.id)}`;
    const who = [d.companyName, d.ownerName].filter(Boolean).join(" · ");
    if (d.closeDate && d.closeDate < asOf) {
      out.push({
        id: `pipeline:overdue-close:${d.id}`,
        severity: "critical",
        category: "pipeline",
        domain: "crm",
        title: `Past close date, still open: ${d.dealName}`,
        detail: `Expected to close ${d.closeDate} (${daysBetween(d.closeDate, asOf)} days ago); now in ${d.stageLabel}.${who ? ` ${who}.` : ""}`,
        amount: r2(d.amount),
        link,
        subject: d.ownerName,
        date: d.closeDate,
      });
      continue;
    }
    if (!d.createdAt) continue;
    const age = daysBetween(d.createdAt, asOf);
    if (age <= STUCK_DEAL_DAYS) continue;
    out.push({
      id: `pipeline:stuck:${d.id}`,
      severity: age > STUCK_DEAL_CRITICAL_DAYS ? "critical" : "warning",
      category: "pipeline",
      domain: "crm",
      title: `Open ${age} days: ${d.dealName}`,
      detail: `Still in ${d.stageLabel}, created ${d.createdAt.slice(0, 10)}.${who ? ` ${who}.` : ""}`,
      amount: r2(d.amount),
      link,
      subject: d.ownerName,
      date: d.createdAt.slice(0, 10),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Rule 5: account managers behind their month-to-date target.

export interface OwnerTargetInput {
  ownerId: string;
  ownerName: string;
  currentMonth: string; // YYYY-MM
  currentTarget: number;
  currentActual: number;
}

/** Share of the month elapsed at asOf (asOf day counted as complete). */
export function monthElapsedShare(asOf: string): number {
  const [y, m, d] = asOf.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Math.min(1, d / days);
}

/** Month-to-date target = monthly target × share of the month elapsed (asOf month only). */
export function targetPaceAlerts(owners: OwnerTargetInput[], asOf: string, portal: Portal): Alert[] {
  const asOfMonth = asOf.slice(0, 7);
  const share = monthElapsedShare(asOf);
  const out: Alert[] = [];
  for (const o of owners) {
    if (o.currentMonth !== asOfMonth || o.currentTarget <= 0) continue;
    const mtdTarget = r2(o.currentTarget * share);
    const pace = mtdTarget > 0 ? o.currentActual / mtdTarget : 1;
    if (pace >= TARGET_PACE_WARNING) continue;
    out.push({
      id: `targets:${o.ownerId}:${o.currentMonth}`,
      severity: pace < TARGET_PACE_CRITICAL ? "critical" : "warning",
      category: "targets",
      domain: "targets",
      title: `${o.ownerName} at ${Math.round(pace * 100)}% of month-to-date target`,
      detail: `${aed(o.currentActual)} closed-won so far against a month-to-date target of ${aed(mtdTarget)} (${aed(o.currentTarget)} for the month).`,
      amount: r2(Math.max(0, mtdTarget - o.currentActual)),
      link: portal === "sales" ? "/sales/targets" : "/ceo/sales",
      subject: o.ownerName,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Rule 6: campaigns with CPL far above average.

export interface CampaignInput {
  campaignId: string;
  name: string;
  channel: string | null;
  spendAed: number;
  leads: number;
}

export function campaignCplAlerts(campaigns: CampaignInput[], window: { from: string; to: string }): Alert[] {
  const spend = campaigns.reduce((s, c) => s + c.spendAed, 0);
  const leads = campaigns.reduce((s, c) => s + c.leads, 0);
  if (!leads) return [];
  const avg = spend / leads;
  const out: Alert[] = [];
  for (const c of campaigns) {
    if (c.spendAed < CPL_MIN_SPEND_AED) continue;
    if (c.leads === 0) {
      out.push({
        id: `marketing:${c.campaignId}`,
        severity: "critical",
        category: "marketing",
        domain: "marketing",
        title: `${c.name}: spend with no leads`,
        detail: `${aed(c.spendAed)} spent from ${window.from} to ${window.to} and no leads recorded.`,
        amount: r2(c.spendAed),
        link: "/ceo/marketing",
        subject: c.name,
      });
      continue;
    }
    const cpl = c.spendAed / c.leads;
    const multiple = cpl / avg;
    if (multiple < CPL_WARNING_MULTIPLE) continue;
    out.push({
      id: `marketing:${c.campaignId}`,
      severity: multiple >= CPL_CRITICAL_MULTIPLE ? "critical" : "warning",
      category: "marketing",
      domain: "marketing",
      title: `${c.name}: CPL ${multiple.toFixed(1)}× the average`,
      detail: `Cost per lead ${aed(cpl)} vs an average of ${aed(avg)} across all campaigns (${window.from} to ${window.to}); ${aed(c.spendAed)} spent for ${plural(c.leads, "lead")}.`,
      amount: r2(c.spendAed),
      link: "/ceo/marketing",
      subject: c.name,
    });
  }
  return out;
}
