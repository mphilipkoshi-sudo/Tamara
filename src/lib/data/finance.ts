import "server-only";

import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { assertAccess, type SessionUser } from "@/lib/contracts";
import { bills, employees, invoices, payments, pnlMonths } from "@/lib/db/schema";
import {
  type DateRange,
  type IsoDate,
  type Month,
  type Page,
  addDays,
  dataAsOf,
  getDb,
  monthConds,
  n,
  paging,
  r2,
  rangeConds,
  ratio,
  toPage,
} from "./_shared";

// Domain "finance" (CEO only), except payroll functions at the bottom: domain "payroll".
// "Today" is data_as_of. Overdue = Status AUTHORISED and DueDate < asOf. Invoice amounts include VAT.

// ------------------------------- P&L -------------------------------

export interface PnlMonthRow {
  month: Month;
  monthToDate: boolean;
  revenue: number;
  costOfSales: number;
  grossProfit: number;
  salaries: number;
  rent: number;
  marketing: number;
  otherOperatingExpenses: number;
  /** salaries + rent + marketing + otherOperatingExpenses */
  operatingExpenses: number;
  /** costOfSales + operatingExpenses */
  totalExpenses: number;
  netProfit: number;
  grossMarginPct: number | null;
  netMarginPct: number | null;
}

export interface MonthRange {
  fromMonth?: Month;
  toMonth?: Month;
}

/** P&L rows straight from the Finance report (one per month, 2025-06..current; current month MonthToDate). */
export async function getPnlByMonth(user: SessionUser, f: MonthRange = {}): Promise<PnlMonthRow[]> {
  assertAccess(user, "finance");
  const db = await getDb();
  const rows = await db
    .select()
    .from(pnlMonths)
    .where(and(...monthConds(pnlMonths.month, f.fromMonth, f.toMonth)))
    .orderBy(asc(pnlMonths.month));
  return rows.map((r) => {
    const opex = r.salaries + r.rent + r.marketing + r.otherOperatingExpenses;
    return {
      month: r.month,
      monthToDate: r.monthToDate,
      revenue: r2(r.revenue),
      costOfSales: r2(r.costOfSales),
      grossProfit: r2(r.grossProfit),
      salaries: r2(r.salaries),
      rent: r2(r.rent),
      marketing: r2(r.marketing),
      otherOperatingExpenses: r2(r.otherOperatingExpenses),
      operatingExpenses: r2(opex),
      totalExpenses: r2(r.costOfSales + opex),
      netProfit: r2(r.netProfit),
      grossMarginPct: ratio(r.grossProfit, r.revenue),
      netMarginPct: ratio(r.netProfit, r.revenue),
    };
  });
}

export type PnlTotals = Omit<PnlMonthRow, "month" | "monthToDate"> & { fromMonth: Month | null; toMonth: Month | null; months: number; includesMonthToDate: boolean };

/** Sum of P&L months in range (default: all months). */
export async function getPnlTotals(user: SessionUser, f: MonthRange = {}): Promise<PnlTotals> {
  const rows = await getPnlByMonth(user, f);
  const sum = (k: keyof PnlMonthRow) => r2(rows.reduce((s, r) => s + (r[k] as number), 0));
  const revenue = sum("revenue"), gp = sum("grossProfit"), np = sum("netProfit");
  return {
    fromMonth: rows[0]?.month ?? null,
    toMonth: rows.at(-1)?.month ?? null,
    months: rows.length,
    includesMonthToDate: rows.some((r) => r.monthToDate),
    revenue,
    costOfSales: sum("costOfSales"),
    grossProfit: gp,
    salaries: sum("salaries"),
    rent: sum("rent"),
    marketing: sum("marketing"),
    otherOperatingExpenses: sum("otherOperatingExpenses"),
    operatingExpenses: sum("operatingExpenses"),
    totalExpenses: sum("totalExpenses"),
    netProfit: np,
    grossMarginPct: ratio(gp, revenue),
    netMarginPct: ratio(np, revenue),
  };
}

// ------------------------------- Receivables -------------------------------

export type AgingBucket = "current" | "0-30" | "31-60" | "61-90" | "90+";
export const AGING_BUCKETS: readonly AgingBucket[] = ["current", "0-30", "31-60", "61-90", "90+"];

/** days past due = asOf - DueDate. current: not yet due (<= 0). "0-30": 1..30 days, "31-60", "61-90", "90+": > 90. */
function bucketSql(asOf: string) {
  const d = sql`(julianday(${asOf}) - julianday(${invoices.dueDate}))`;
  return sql<AgingBucket>`case when ${d} <= 0 then 'current' when ${d} <= 30 then '0-30' when ${d} <= 60 then '31-60' when ${d} <= 90 then '61-90' else '90+' end`;
}

export interface ReceivablesSummary {
  asOf: IsoDate;
  outstandingCount: number;
  outstandingAmount: number; // SUM(AmountDue) of AUTHORISED
  overdueCount: number;
  overdueAmount: number;
  notYetDueAmount: number;
  aging: { bucket: AgingBucket; count: number; amount: number }[];
}

export async function getReceivablesSummary(user: SessionUser): Promise<ReceivablesSummary> {
  assertAccess(user, "finance");
  const db = await getDb();
  const asOf = await dataAsOf();
  const b = bucketSql(asOf);
  const rows = await db
    .select({ bucket: b, count: sql<number>`count(*)`, amount: sql<number>`coalesce(sum(${invoices.amountDue}), 0)` })
    .from(invoices)
    .where(eq(invoices.status, "AUTHORISED"))
    .groupBy(b);
  const by = new Map(rows.map((r) => [r.bucket, r]));
  const aging = AGING_BUCKETS.map((k) => ({ bucket: k, count: n(by.get(k)?.count), amount: r2(by.get(k)?.amount) }));
  const overdue = aging.filter((a) => a.bucket !== "current");
  return {
    asOf,
    outstandingCount: aging.reduce((s, a) => s + a.count, 0),
    outstandingAmount: r2(aging.reduce((s, a) => s + a.amount, 0)),
    overdueCount: overdue.reduce((s, a) => s + a.count, 0),
    overdueAmount: r2(overdue.reduce((s, a) => s + a.amount, 0)),
    notYetDueAmount: aging[0].amount,
    aging,
  };
}

export interface InvoiceRow {
  id: string;
  invoiceNumber: string | null;
  contactId: string | null;
  contactName: string | null;
  reference: string | null;
  date: IsoDate;
  dueDate: IsoDate;
  total: number;
  amountPaid: number;
  amountDue: number;
  status: string;
  fullyPaidOn: IsoDate | null;
  /** asOf - dueDate for unpaid invoices (negative = days until due); null when paid */
  daysOverdue: number | null;
  bucket: AgingBucket | null;
}

export interface InvoiceFilters extends DateRange {
  /** "outstanding" (AUTHORISED, default), "overdue", "paid", "all" */
  status?: "outstanding" | "overdue" | "paid" | "all";
  contactId?: string;
  bucket?: AgingBucket;
  page?: number;
  pageSize?: number;
  sort?: "dueDate" | "amountDue" | "date" | "total";
  dir?: "asc" | "desc";
}

/** Paged invoices. from/to on invoice Date. Default: outstanding, oldest due first. */
export async function listInvoices(user: SessionUser, f: InvoiceFilters = {}): Promise<Page<InvoiceRow>> {
  assertAccess(user, "finance");
  const db = await getDb();
  const asOf = await dataAsOf();
  const { page, pageSize, offset } = paging(f.page, f.pageSize);
  const b = bucketSql(asOf);
  const c: SQL[] = [...rangeConds(invoices.date, f)];
  const status = f.status ?? "outstanding";
  if (status === "outstanding") c.push(eq(invoices.status, "AUTHORISED"));
  if (status === "overdue") c.push(eq(invoices.status, "AUTHORISED"), sql`${invoices.dueDate} < ${asOf}`);
  if (status === "paid") c.push(eq(invoices.status, "PAID"));
  if (f.contactId) c.push(eq(invoices.contactId, f.contactId));
  if (f.bucket) c.push(eq(invoices.status, "AUTHORISED"), sql`${b} = ${f.bucket}`);
  const where = and(...c);
  const sortCol = { dueDate: invoices.dueDate, amountDue: invoices.amountDue, date: invoices.date, total: invoices.total }[f.sort ?? "dueDate"];
  const dir = (f.dir ?? (f.sort && f.sort !== "dueDate" ? "desc" : "asc")) === "asc" ? asc : desc;
  const [{ total }] = await db.select({ total: sql<number>`count(*)` }).from(invoices).where(where);
  const rows = await db
    .select({
      id: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      contactId: invoices.contactId,
      contactName: invoices.contactName,
      reference: invoices.reference,
      date: invoices.date,
      dueDate: invoices.dueDate,
      total: invoices.total,
      amountPaid: invoices.amountPaid,
      amountDue: invoices.amountDue,
      status: invoices.status,
      fullyPaidOn: invoices.fullyPaidOn,
      days: sql<number>`cast(julianday(${asOf}) - julianday(${invoices.dueDate}) as integer)`,
      bucket: b,
    })
    .from(invoices)
    .where(where)
    .orderBy(dir(sortCol), asc(invoices.id))
    .limit(pageSize)
    .offset(offset);
  return toPage(
    rows.map(({ days, bucket, ...r }) => {
      const unpaid = r.status === "AUTHORISED";
      return {
        ...r,
        total: r2(r.total),
        amountPaid: r2(r.amountPaid),
        amountDue: r2(r.amountDue),
        daysOverdue: unpaid ? n(days) : null,
        bucket: unpaid ? bucket : null,
      };
    }),
    n(total),
    page,
    pageSize,
  );
}

export interface OverdueCustomerRow {
  contactId: string | null;
  contactName: string | null;
  invoices: number;
  amountDue: number;
  oldestDueDate: IsoDate | null;
  maxDaysOverdue: number;
}

/** Customers with overdue invoices, biggest overdue amount first. */
export async function getOverdueByCustomer(user: SessionUser, f: { limit?: number } = {}): Promise<OverdueCustomerRow[]> {
  assertAccess(user, "finance");
  const db = await getDb();
  const asOf = await dataAsOf();
  const rows = await db
    .select({
      contactId: invoices.contactId,
      contactName: sql<string | null>`max(${invoices.contactName})`,
      invoices: sql<number>`count(*)`,
      amountDue: sql<number>`coalesce(sum(${invoices.amountDue}), 0)`,
      oldest: sql<string | null>`min(${invoices.dueDate})`,
    })
    .from(invoices)
    .where(and(eq(invoices.status, "AUTHORISED"), sql`${invoices.dueDate} < ${asOf}`))
    .groupBy(invoices.contactId)
    .orderBy(desc(sql`sum(${invoices.amountDue})`))
    .limit(Math.min(500, Math.max(1, f.limit ?? 20)));
  return rows.map((r) => ({
    contactId: r.contactId,
    contactName: r.contactName,
    invoices: n(r.invoices),
    amountDue: r2(r.amountDue),
    oldestDueDate: r.oldest,
    maxDaysOverdue: r.oldest ? Math.round((Date.parse(asOf) - Date.parse(r.oldest)) / 86_400_000) : 0,
  }));
}

export interface CollectionsMonth {
  month: Month;
  collected: number; // SUM(payments.Amount) by payment Date
  payments: number;
  invoiced: number; // SUM(invoices.Total) by invoice Date
  invoicesIssued: number;
}

/** Cash collected (payments) vs invoiced per month. from/to on the respective dates. */
export async function getCollectionsByMonth(user: SessionUser, f: DateRange = {}): Promise<CollectionsMonth[]> {
  assertAccess(user, "finance");
  const db = await getDb();
  const pay = await db
    .select({ month: payments.month, amount: sql<number>`coalesce(sum(${payments.amount}), 0)`, count: sql<number>`count(*)` })
    .from(payments)
    .where(and(...rangeConds(payments.date, f)))
    .groupBy(payments.month);
  const inv = await db
    .select({ month: invoices.month, amount: sql<number>`coalesce(sum(${invoices.total}), 0)`, count: sql<number>`count(*)` })
    .from(invoices)
    .where(and(...rangeConds(invoices.date, f)))
    .groupBy(invoices.month);
  const months = [...new Set([...pay.map((p) => p.month), ...inv.map((i) => i.month)])].sort();
  const pm = new Map(pay.map((p) => [p.month, p]));
  const im = new Map(inv.map((i) => [i.month, i]));
  return months.map((m) => ({
    month: m,
    collected: r2(pm.get(m)?.amount),
    payments: n(pm.get(m)?.count),
    invoiced: r2(im.get(m)?.amount),
    invoicesIssued: n(im.get(m)?.count),
  }));
}

export interface Dso {
  asOf: IsoDate;
  days: number;
  receivables: number; // outstanding AmountDue at asOf
  creditSales: number; // SUM(invoice Total) dated in (asOf - days, asOf]
  /** receivables / creditSales * days, 1 dp */
  dso: number | null;
}

/** Days Sales Outstanding over a trailing window (default 90 days). */
export async function getDso(user: SessionUser, f: { days?: number } = {}): Promise<Dso> {
  assertAccess(user, "finance");
  const db = await getDb();
  const asOf = await dataAsOf();
  const days = Math.min(365, Math.max(7, Math.floor(f.days ?? 90)));
  const start = addDays(asOf, -days);
  const [ar] = await db
    .select({ a: sql<number>`coalesce(sum(${invoices.amountDue}), 0)` })
    .from(invoices)
    .where(eq(invoices.status, "AUTHORISED"));
  const [sales] = await db
    .select({ a: sql<number>`coalesce(sum(${invoices.total}), 0)` })
    .from(invoices)
    .where(and(sql`${invoices.date} > ${start}`, sql`${invoices.date} <= ${asOf}`));
  const receivables = r2(ar.a), creditSales = r2(sales.a);
  return { asOf, days, receivables, creditSales, dso: creditSales ? Math.round((receivables / creditSales) * days * 10) / 10 : null };
}

export interface CustomerRevenueRow {
  contactId: string | null;
  contactName: string | null;
  invoices: number;
  invoiced: number;
  paid: number;
  outstanding: number;
}

/** Customers by invoiced total (incl. VAT). from/to on invoice Date. */
export async function getTopCustomersByInvoiced(user: SessionUser, f: DateRange & { limit?: number } = {}): Promise<CustomerRevenueRow[]> {
  assertAccess(user, "finance");
  const db = await getDb();
  const rows = await db
    .select({
      contactId: invoices.contactId,
      contactName: sql<string | null>`max(${invoices.contactName})`,
      invoices: sql<number>`count(*)`,
      invoiced: sql<number>`coalesce(sum(${invoices.total}), 0)`,
      paid: sql<number>`coalesce(sum(${invoices.amountPaid}), 0)`,
      outstanding: sql<number>`coalesce(sum(${invoices.amountDue}), 0)`,
    })
    .from(invoices)
    .where(and(...rangeConds(invoices.date, f)))
    .groupBy(invoices.contactId)
    .orderBy(desc(sql`sum(${invoices.total})`))
    .limit(Math.min(500, Math.max(1, f.limit ?? 10)));
  return rows.map((r) => ({ ...r, invoices: n(r.invoices), invoiced: r2(r.invoiced), paid: r2(r.paid), outstanding: r2(r.outstanding) }));
}

// ------------------------------- Payables -------------------------------

export interface BillRow {
  id: string;
  supplierId: string | null;
  contactName: string | null;
  reference: string | null;
  date: IsoDate;
  dueDate: IsoDate;
  total: number;
  amountDue: number;
  status: string;
  daysOverdue: number; // asOf - dueDate (negative = due in N days)
}

export interface BillsPayable {
  asOf: IsoDate;
  outstandingCount: number;
  outstandingAmount: number;
  overdueCount: number;
  overdueAmount: number;
  dueNext30Amount: number; // due in [asOf, asOf+30]
  bills: BillRow[]; // all unpaid bills, by due date
}

/** Supplier bills not yet paid (Status AUTHORISED / AmountDue > 0). */
export async function getBillsPayable(user: SessionUser): Promise<BillsPayable> {
  assertAccess(user, "finance");
  const db = await getDb();
  const asOf = await dataAsOf();
  const in30 = addDays(asOf, 30);
  const rows = await db
    .select({
      id: bills.id,
      supplierId: bills.supplierId,
      contactName: bills.contactName,
      reference: bills.reference,
      date: bills.date,
      dueDate: bills.dueDate,
      total: bills.total,
      amountDue: bills.amountDue,
      status: bills.status,
      days: sql<number>`cast(julianday(${asOf}) - julianday(${bills.dueDate}) as integer)`,
    })
    .from(bills)
    .where(sql`${bills.status} <> 'PAID' and ${bills.amountDue} > 0`)
    .orderBy(asc(bills.dueDate));
  const list = rows.map(({ days, ...r }) => ({ ...r, total: r2(r.total), amountDue: r2(r.amountDue), daysOverdue: n(days) }));
  const overdue = list.filter((b) => b.dueDate < asOf);
  return {
    asOf,
    outstandingCount: list.length,
    outstandingAmount: r2(list.reduce((s, b) => s + b.amountDue, 0)),
    overdueCount: overdue.length,
    overdueAmount: r2(overdue.reduce((s, b) => s + b.amountDue, 0)),
    dueNext30Amount: r2(list.filter((b) => b.dueDate >= asOf && b.dueDate <= in30).reduce((s, b) => s + b.amountDue, 0)),
    bills: list,
  };
}

/** Headline finance KPIs for the CEO overview (one call). */
export async function getFinanceSummary(user: SessionUser) {
  assertAccess(user, "finance");
  const [pnl, ar, dso, ap] = await Promise.all([getPnlByMonth(user), getReceivablesSummary(user), getDso(user), getBillsPayable(user)]);
  const asOf = ar.asOf;
  const year = asOf.slice(0, 4);
  const ytd = pnl.filter((r) => r.month.startsWith(year));
  const sum = (rs: PnlMonthRow[], k: keyof PnlMonthRow) => r2(rs.reduce((s, r) => s + (r[k] as number), 0));
  return {
    asOf,
    currentMonth: pnl.at(-1) ?? null,
    previousMonth: pnl.at(-2) ?? null,
    ytd: { year, revenue: sum(ytd, "revenue"), grossProfit: sum(ytd, "grossProfit"), netProfit: sum(ytd, "netProfit"), totalExpenses: sum(ytd, "totalExpenses") },
    receivables: { outstanding: ar.outstandingAmount, overdue: ar.overdueAmount, overdueCount: ar.overdueCount, dso: dso.dso },
    payables: { outstanding: ap.outstandingAmount, overdue: ap.overdueAmount, dueNext30: ap.dueNext30Amount },
  };
}

// ------------------------------- Payroll (domain "payroll") -------------------------------

export interface EmployeeRow {
  id: string;
  name: string;
  department: string | null;
  jobTitle: string | null;
  startDate: IsoDate | null;
  monthlySalaryAed: number;
  allowancesAed: number;
  monthlyTotalAed: number;
  status: string | null;
  crmOwnerId: string | null;
}

export async function listEmployees(user: SessionUser): Promise<EmployeeRow[]> {
  assertAccess(user, "payroll");
  const db = await getDb();
  const rows = await db.select().from(employees).orderBy(asc(employees.id));
  return rows.map((e) => ({
    id: e.id,
    name: `${e.firstName} ${e.lastName}`,
    department: e.department,
    jobTitle: e.jobTitle,
    startDate: e.startDate,
    monthlySalaryAed: r2(e.monthlySalaryAed),
    allowancesAed: r2(e.allowancesAed),
    monthlyTotalAed: r2(e.monthlySalaryAed + e.allowancesAed),
    status: e.status,
    crmOwnerId: e.crmOwnerId,
  }));
}

export interface PayrollSummary {
  headcount: number; // ACTIVE employees
  monthlySalaryAed: number;
  monthlyAllowancesAed: number;
  monthlyTotalAed: number;
  annualTotalAed: number; // monthly x 12
  byDepartment: { department: string; headcount: number; monthlySalaryAed: number; monthlyAllowancesAed: number; monthlyTotalAed: number }[];
}

/** Payroll from the Employees register (ACTIVE only). Not the same as P&L "Salaries" (which is the booked expense). */
export async function getPayrollSummary(user: SessionUser): Promise<PayrollSummary> {
  assertAccess(user, "payroll");
  const db = await getDb();
  const rows = await db
    .select({
      department: employees.department,
      headcount: sql<number>`count(*)`,
      salary: sql<number>`coalesce(sum(${employees.monthlySalaryAed}), 0)`,
      allowances: sql<number>`coalesce(sum(${employees.allowancesAed}), 0)`,
    })
    .from(employees)
    .where(eq(employees.status, "ACTIVE"))
    .groupBy(employees.department)
    .orderBy(desc(sql`sum(${employees.monthlySalaryAed} + ${employees.allowancesAed})`));
  const byDepartment = rows.map((r) => ({
    department: r.department ?? "Unassigned",
    headcount: n(r.headcount),
    monthlySalaryAed: r2(r.salary),
    monthlyAllowancesAed: r2(r.allowances),
    monthlyTotalAed: r2(n(r.salary) + n(r.allowances)),
  }));
  const s = byDepartment.reduce((a, d) => a + d.monthlySalaryAed, 0);
  const al = byDepartment.reduce((a, d) => a + d.monthlyAllowancesAed, 0);
  return {
    headcount: byDepartment.reduce((a, d) => a + d.headcount, 0),
    monthlySalaryAed: r2(s),
    monthlyAllowancesAed: r2(al),
    monthlyTotalAed: r2(s + al),
    annualTotalAed: r2((s + al) * 12),
    byDepartment,
  };
}
