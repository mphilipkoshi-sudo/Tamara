import "server-only";

import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import { assertAccess, type SessionUser } from "@/lib/contracts";
import { getDb } from "@/lib/db";
import { companies, contacts, owners, salesOrders } from "@/lib/db/schema";
import {
  getDataAsOf,
  getDealsByCompany,
  getMarketingByCampaign,
  getTargetsVsActual,
  listDeals,
  listInvoices,
  listProducts,
} from "@/lib/data";
import { effectiveOwnerId } from "@/lib/data/_shared";
import { CATEGORY_META, getAlerts, type Alert } from "@/lib/alerts";
import { DATASET_INFO, type ExportDataset } from "./catalog";
import type { CsvColumn } from "./csv";

export interface ExportParams {
  from?: string;
  to?: string;
  owner?: string;
}

export interface ExportResult {
  columns: CsvColumn<Record<string, unknown>>[];
  rows: Record<string, unknown>[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const OWNER = /^OWN-\d{3}$/;

/** Validate query params against what the dataset honours; anything else is dropped. */
export function parseExportParams(dataset: ExportDataset, q: URLSearchParams): ExportParams {
  const allowed = DATASET_INFO[dataset].params;
  const out: ExportParams = {};
  const from = q.get("from");
  const to = q.get("to");
  const owner = q.get("owner");
  if (allowed.includes("from") && from && ISO_DATE.test(from)) out.from = from;
  if (allowed.includes("to") && to && ISO_DATE.test(to)) out.to = to;
  if (allowed.includes("owner") && owner && OWNER.test(owner)) out.owner = owner;
  return out;
}

/** Build columns from [key, header] pairs, reading row[key]. */
function cols(spec: [key: string, header: string][]): CsvColumn<Record<string, unknown>>[] {
  return spec.map(([key, header]) => ({ key, header, value: (r) => r[key] as never }));
}

async function allPages<T>(fetch: (page: number) => Promise<{ rows: T[]; pageCount: number }>): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= 1000; page++) {
    const p = await fetch(page);
    out.push(...p.rows);
    if (page >= p.pageCount) break;
  }
  return out;
}

// ---- small queries the Data lane does not expose (each calls assertAccess) ---------------------------------

async function queryContacts(user: SessionUser, p: ExportParams) {
  assertAccess(user, "crm");
  const db = await getDb();
  const owner = effectiveOwnerId(user, p.owner);
  const c: SQL[] = [];
  if (owner) c.push(eq(contacts.ownerId, owner));
  if (p.from) c.push(sql`substr(${contacts.createdAt}, 1, 10) >= ${p.from}`);
  if (p.to) c.push(sql`substr(${contacts.createdAt}, 1, 10) <= ${p.to}`);
  return db
    .select({
      id: contacts.id,
      firstName: contacts.firstName,
      lastName: contacts.lastName,
      email: contacts.email,
      jobTitle: contacts.jobTitle,
      companyId: contacts.companyId,
      companyName: companies.name,
      ownerId: contacts.ownerId,
      ownerName: owners.name,
      lifecycleStage: contacts.lifecycleStage,
      leadSource: contacts.leadSource,
      campaignId: contacts.campaignId,
      createdAt: contacts.createdAt,
    })
    .from(contacts)
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .leftJoin(owners, eq(owners.id, contacts.ownerId))
    .where(c.length ? and(...c) : undefined)
    .orderBy(asc(contacts.id));
}

async function queryCompanies(user: SessionUser, p: ExportParams) {
  assertAccess(user, "crm");
  const db = await getDb();
  const owner = effectiveOwnerId(user, p.owner);
  const base = await db
    .select({
      id: companies.id,
      name: companies.name,
      industry: companies.industry,
      city: companies.city,
      country: companies.country,
      size: companies.size,
      lifecycle: companies.lifecycle,
      ownerId: companies.ownerId,
      ownerName: owners.name,
      createdAt: companies.createdAt,
    })
    .from(companies)
    .leftJoin(owners, eq(owners.id, companies.ownerId))
    .where(owner ? eq(companies.ownerId, owner) : undefined)
    .orderBy(asc(companies.id));
  const perf = new Map((await getDealsByCompany(user, { ownerId: p.owner, limit: 500 })).map((c) => [c.companyId, c]));
  return base.map((c) => {
    const d = perf.get(c.id);
    return {
      ...c,
      dealCount: d?.dealCount ?? 0,
      openCount: d?.openCount ?? 0,
      openAmount: d?.openAmount ?? 0,
      wonCount: d?.wonCount ?? 0,
      wonAmount: d?.wonAmount ?? 0,
      lostCount: d?.lostCount ?? 0,
      lastWonDate: d?.lastWonDate ?? null,
    };
  });
}

async function queryOrders(user: SessionUser, p: ExportParams) {
  assertAccess(user, "erp");
  const db = await getDb();
  const asOf = await getDataAsOf();
  const c: SQL[] = [];
  if (p.from) c.push(sql`${salesOrders.orderDate} >= ${p.from}`);
  if (p.to) c.push(sql`${salesOrders.orderDate} <= ${p.to}`);
  const rows = await db
    .select({
      id: salesOrders.id,
      orderDate: salesOrders.orderDate,
      customerId: salesOrders.customerId,
      customerName: salesOrders.customerName,
      status: salesOrders.status,
      promisedDate: salesOrders.promisedDate,
      deliveredDate: salesOrders.deliveredDate,
      dealId: salesOrders.dealId,
      salespersonId: salesOrders.salespersonId,
      lineCount: salesOrders.lineCount,
      amountUntaxedAed: salesOrders.amountUntaxedAed,
      amountTaxAed: salesOrders.amountTaxAed,
      amountTotalAed: salesOrders.amountTotalAed,
      daysLate: sql<number | null>`case
        when ${salesOrders.promisedDate} is null then null
        when ${salesOrders.deliveredDate} is not null then cast(julianday(${salesOrders.deliveredDate}) - julianday(${salesOrders.promisedDate}) as integer)
        else cast(julianday(${asOf}) - julianday(${salesOrders.promisedDate}) as integer) end`,
    })
    .from(salesOrders)
    .where(c.length ? and(...c) : undefined)
    .orderBy(asc(salesOrders.orderDate), asc(salesOrders.id));
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return rows.map((r) => ({
    ...r,
    amountUntaxedAed: r2(r.amountUntaxedAed),
    amountTaxAed: r2(r.amountTaxAed),
    amountTotalAed: r2(r.amountTotalAed),
  }));
}

// ---- the registry ------------------------------------------------------------------------------------------

type Loader = (user: SessionUser, p: ExportParams) => Promise<ExportResult>;

const LOADERS: Record<ExportDataset, Loader> = {
  deals: async (user, p) => ({
    columns: cols([
      ["id", "Deal ID"],
      ["dealName", "Deal"],
      ["stageLabel", "Stage"],
      ["isOpen", "Open"],
      ["amount", "Amount (AED)"],
      ["closeDate", "Close date"],
      ["createdAt", "Created"],
      ["ownerId", "Owner ID"],
      ["ownerName", "Owner"],
      ["companyId", "Company ID"],
      ["companyName", "Company"],
      ["contactId", "Contact ID"],
      ["campaignId", "Campaign ID"],
      ["lostReason", "Lost reason"],
    ]),
    rows: (await allPages((page) =>
      listDeals(user, { from: p.from, to: p.to, ownerId: p.owner, page, pageSize: 200, sort: "closeDate", dir: "desc" }),
    )) as unknown as Record<string, unknown>[],
  }),
  companies: async (user, p) => ({
    columns: cols([
      ["id", "Company ID"],
      ["name", "Company"],
      ["industry", "Industry"],
      ["city", "City"],
      ["country", "Country"],
      ["size", "Size"],
      ["lifecycle", "Lifecycle"],
      ["ownerId", "Owner ID"],
      ["ownerName", "Owner"],
      ["createdAt", "Created"],
      ["dealCount", "Deals"],
      ["openCount", "Open deals"],
      ["openAmount", "Open amount (AED)"],
      ["wonCount", "Won deals"],
      ["wonAmount", "Won amount (AED)"],
      ["lostCount", "Lost deals"],
      ["lastWonDate", "Last won"],
    ]),
    rows: await queryCompanies(user, p),
  }),
  contacts: async (user, p) => ({
    columns: cols([
      ["id", "Contact ID"],
      ["firstName", "First name"],
      ["lastName", "Last name"],
      ["email", "Email"],
      ["jobTitle", "Job title"],
      ["companyId", "Company ID"],
      ["companyName", "Company"],
      ["ownerId", "Owner ID"],
      ["ownerName", "Owner"],
      ["lifecycleStage", "Lifecycle stage"],
      ["leadSource", "Lead source"],
      ["campaignId", "Campaign ID"],
      ["createdAt", "Created"],
    ]),
    rows: await queryContacts(user, p),
  }),
  targets: async (user, p) => ({
    columns: cols([
      ["ownerId", "Owner ID"],
      ["ownerName", "Owner"],
      ["team", "Team"],
      ["month", "Month"],
      ["targetAed", "Target (AED)"],
      ["actualAed", "Closed-won (AED)"],
      ["wonCount", "Won deals"],
      ["attainment", "Attainment (ratio)"],
      ["monthToDate", "Month to date"],
    ]),
    rows: (await getTargetsVsActual(user, { year: Number((await getDataAsOf()).slice(0, 4)), ownerId: p.owner })) as unknown as Record<
      string,
      unknown
    >[],
  }),
  invoices: async (user, p) => ({
    columns: invoiceColumns,
    rows: (await allPages((page) =>
      listInvoices(user, { status: "all", from: p.from, to: p.to, page, pageSize: 200, sort: "date", dir: "asc" }),
    )) as unknown as Record<string, unknown>[],
  }),
  overdue: async (user) => ({
    columns: invoiceColumns,
    rows: (await allPages((page) =>
      listInvoices(user, { status: "overdue", page, pageSize: 200, sort: "dueDate", dir: "asc" }),
    )) as unknown as Record<string, unknown>[],
  }),
  orders: async (user, p) => ({
    columns: cols([
      ["id", "Order ID"],
      ["orderDate", "Order date"],
      ["customerId", "Customer ID"],
      ["customerName", "Customer"],
      ["status", "Status"],
      ["promisedDate", "Promised"],
      ["deliveredDate", "Delivered"],
      ["daysLate", "Days late"],
      ["dealId", "Deal ID"],
      ["salespersonId", "Salesperson ID"],
      ["lineCount", "Lines"],
      ["amountUntaxedAed", "Untaxed (AED)"],
      ["amountTaxAed", "VAT (AED)"],
      ["amountTotalAed", "Total (AED)"],
    ]),
    rows: await queryOrders(user, p),
  }),
  stock: async (user) => ({
    columns: cols([
      ["sku", "SKU"],
      ["name", "Product"],
      ["category", "Category"],
      ["supplierId", "Supplier ID"],
      ["supplierName", "Supplier"],
      ["onHand", "On hand"],
      ["reorderLevel", "Reorder level"],
      ["shortfall", "Shortfall"],
      ["incomingQty", "Incoming (open POs)"],
      ["nextIncomingDate", "Next incoming"],
      ["unitCostAed", "Unit cost (AED)"],
      ["listPriceAed", "List price (AED)"],
      ["leadTimeDays", "Lead time (days)"],
    ]),
    rows: (await listProducts(user)) as unknown as Record<string, unknown>[],
  }),
  campaigns: async (user, p) => ({
    columns: cols([
      ["campaignId", "Campaign ID"],
      ["name", "Campaign"],
      ["channel", "Channel"],
      ["objective", "Objective"],
      ["status", "Status"],
      ["startDate", "Start"],
      ["endDate", "End"],
      ["dailyBudgetAed", "Daily budget (AED)"],
      ["spendAed", "Spend (AED)"],
      ["impressions", "Impressions"],
      ["clicks", "Clicks"],
      ["leads", "Leads"],
      ["ctr", "CTR (ratio)"],
      ["cpcAed", "CPC (AED)"],
      ["cplAed", "CPL (AED)"],
      ["crmContacts", "CRM contacts"],
      ["deals", "Deals"],
      ["wonDeals", "Won deals"],
      ["wonRevenueAed", "Attributed CRM revenue (AED)"],
      ["roas", "ROAS"],
    ]),
    rows: (await getMarketingByCampaign(user, { from: p.from, to: p.to })) as unknown as Record<string, unknown>[],
  }),
  alerts: async (user) => ({
    columns: cols([
      ["severity", "Severity"],
      ["categoryLabel", "Category"],
      ["title", "Alert"],
      ["detail", "Detail"],
      ["amount", "Amount (AED)"],
      ["subject", "About"],
      ["date", "Date"],
      ["link", "Page"],
    ]),
    rows: (await getAlerts(user)).map((a: Alert) => ({ ...a, categoryLabel: CATEGORY_META[a.category].label })),
  }),
};

const invoiceColumns = cols([
  ["invoiceNumber", "Invoice"],
  ["id", "Invoice ID"],
  ["contactId", "Customer ID"],
  ["contactName", "Customer"],
  ["reference", "Sales order"],
  ["date", "Date"],
  ["dueDate", "Due date"],
  ["status", "Status"],
  ["total", "Total incl. VAT (AED)"],
  ["amountPaid", "Paid (AED)"],
  ["amountDue", "Due (AED)"],
  ["daysOverdue", "Days past due"],
  ["bucket", "Aging bucket"],
  ["fullyPaidOn", "Fully paid on"],
]);

/**
 * Load a dataset for export. The route checks the domain first (assertAccess) and every loader goes through
 * query functions that check it again.
 */
export async function loadDataset(user: SessionUser, dataset: ExportDataset, params: ExportParams): Promise<ExportResult> {
  const domain = DATASET_INFO[dataset].domain;
  if (domain) assertAccess(user, domain);
  return LOADERS[dataset](user, params);
}
