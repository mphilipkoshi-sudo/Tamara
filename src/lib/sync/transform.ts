import "server-only";

import type * as T from "@/lib/tamra/types";
import type * as S from "@/lib/db/schema";

// Pure API-record -> DB-row mappers. Every snapshot row keeps the original record in `raw`.

type Ins<X extends { $inferInsert: unknown }> = X["$inferInsert"];

const month = (d: string | null | undefined) => (d ? d.slice(0, 7) : null);
const num = (v: unknown): number => {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = Number(v.replace(/[,\s]/g, "").replace(/^AED/i, ""));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
};

export const OPEN_STAGES = [
  "appointmentscheduled",
  "qualifiedtobuy",
  "presentationscheduled",
  "decisionmakerboughtin",
  "contractsent",
] as const;

export function ownerRow(o: T.CrmOwner): Ins<typeof S.owners> {
  return {
    id: o.id,
    firstName: o.firstName,
    lastName: o.lastName,
    name: `${o.firstName} ${o.lastName}`.trim(),
    email: o.email,
    team: o.team,
    archived: !!o.archived,
    raw: o,
  };
}

export function companyRow(c: T.CrmCompany): Ins<typeof S.companies> {
  const p = c.properties;
  return {
    id: c.id,
    name: p.name,
    industry: p.industry,
    city: p.city,
    country: p.country,
    size: p.size,
    ownerId: p.owner_id,
    lifecycle: p.lifecycle,
    createdAt: c.createdAt,
    raw: c,
  };
}

export function contactRow(c: T.CrmContact): Ins<typeof S.contacts> {
  const p = c.properties;
  return {
    id: c.id,
    firstName: p.firstname,
    lastName: p.lastname,
    email: p.email,
    jobTitle: p.jobtitle,
    companyId: p.company_id,
    ownerId: p.owner_id,
    lifecycleStage: p.lifecyclestage,
    leadSource: p.lead_source,
    campaignId: p.campaign_id,
    createdAt: c.createdAt,
    createdMonth: month(c.createdAt),
    raw: c,
  };
}

export function dealRow(d: T.CrmDeal): Ins<typeof S.deals> {
  const p = d.properties;
  const isOpen = (OPEN_STAGES as readonly string[]).includes(p.dealstage);
  return {
    id: d.id,
    dealName: p.dealname,
    amount: num(p.amount),
    currency: p.currency,
    dealStage: p.dealstage,
    pipeline: p.pipeline,
    isOpen,
    closeDate: p.closedate,
    closeMonth: month(p.closedate),
    ownerId: p.owner_id,
    companyId: p.company_id,
    contactId: p.contact_id,
    campaignId: p.campaign_id,
    lostReason: p.lost_reason,
    createdAt: d.createdAt,
    createdMonth: month(d.createdAt),
    raw: d,
  };
}

export function productRow(p: T.ErpProduct): Ins<typeof S.products> {
  return {
    sku: p.sku,
    name: p.name,
    category: p.category,
    supplierId: p.supplier_id,
    unitCostAed: num(p.unit_cost_aed),
    listPriceAed: num(p.list_price_aed),
    onHand: num(p.on_hand),
    reorderLevel: num(p.reorder_level),
    unitOfMeasure: p.unit_of_measure,
    active: p.active !== false,
    incomingQty: p.incoming_qty ?? null,
    incomingEta: p.incoming_eta ?? null,
    raw: p,
  };
}

export function salesOrderRows(o: T.ErpSalesOrder): {
  order: Ins<typeof S.salesOrders>;
  lines: Ins<typeof S.salesOrderLines>[];
} {
  const lines = (o.lines ?? []).map((l, i) => ({
    orderId: o.id,
    lineNo: i + 1,
    sku: l.sku,
    productName: l.product_name,
    quantity: num(l.quantity),
    unitPriceAed: num(l.unit_price_aed),
    unitCostAed: num(l.unit_cost_aed),
    lineTotalAed: num(l.line_total_aed),
  }));
  return {
    order: {
      id: o.id,
      customerId: o.customer_id,
      customerName: o.customer_name,
      orderDate: o.order_date,
      orderMonth: o.order_date.slice(0, 7),
      promisedDate: o.promised_date,
      deliveredDate: o.delivered_date,
      status: o.status,
      dealId: o.deal_id,
      salespersonId: o.salesperson_id,
      amountUntaxedAed: num(o.amount_untaxed_aed),
      amountTaxAed: num(o.amount_tax_aed),
      amountTotalAed: num(o.amount_total_aed),
      lineCount: lines.length,
      raw: o,
    },
    lines,
  };
}

export function purchaseOrderRows(o: T.ErpPurchaseOrder & { note?: string }): {
  order: Ins<typeof S.purchaseOrders>;
  lines: Ins<typeof S.purchaseOrderLines>[];
} {
  return {
    order: {
      id: o.id,
      supplierId: o.supplier_id,
      supplierName: o.supplier_name,
      orderDate: o.order_date,
      expectedDate: o.expected_date,
      status: o.status,
      amountTotalAed: num(o.amount_total_aed),
      note: o.note ?? null,
      raw: o,
    },
    lines: (o.lines ?? []).map((l, i) => ({
      orderId: o.id,
      lineNo: i + 1,
      sku: l.sku,
      quantity: num(l.quantity),
      unitCostAed: num(l.unit_cost_aed),
      lineTotalAed: num(l.line_total_aed),
    })),
  };
}

export function supplierRow(s: T.ErpSupplier): Ins<typeof S.suppliers> {
  return {
    id: s.id,
    name: s.name,
    country: s.country,
    currency: s.currency,
    paymentTermsDays: s.payment_terms_days,
    leadTimeDays: s.lead_time_days,
    raw: s,
  };
}

export function erpCustomerRow(c: T.ErpCustomer): Ins<typeof S.erpCustomers> {
  return { id: c.id, name: c.name, city: c.city, country: c.country, raw: c };
}

export function invoiceRow(i: T.FinanceInvoice): Ins<typeof S.invoices> {
  return {
    id: i.InvoiceID,
    invoiceNumber: i.InvoiceNumber,
    type: i.Type,
    contactId: i.ContactID,
    contactName: i.ContactName,
    reference: i.Reference,
    date: i.Date,
    month: i.Date.slice(0, 7),
    dueDate: i.DueDate,
    currency: i.CurrencyCode,
    subTotal: num(i.SubTotal),
    totalTax: num(i.TotalTax),
    total: num(i.Total),
    amountPaid: num(i.AmountPaid),
    amountDue: num(i.AmountDue),
    status: i.Status,
    fullyPaidOn: i.FullyPaidOnDate ?? null,
    raw: i,
  };
}

export function paymentRow(p: T.FinancePayment): Ins<typeof S.payments> {
  return {
    id: p.PaymentID,
    invoiceId: p.InvoiceID,
    invoiceNumber: p.InvoiceNumber,
    contactId: p.ContactID,
    date: p.Date,
    month: p.Date.slice(0, 7),
    amount: num(p.Amount),
    reference: p.Reference,
    paymentType: p.PaymentType,
    raw: p,
  };
}

export function billRow(b: T.FinanceBill): Ins<typeof S.bills> {
  return {
    id: b.BillID,
    type: b.Type,
    contactName: b.ContactName,
    supplierId: b.SupplierID,
    reference: b.Reference,
    date: b.Date,
    month: b.Date.slice(0, 7),
    dueDate: b.DueDate,
    currency: b.CurrencyCode,
    total: num(b.Total),
    amountDue: num(b.AmountDue),
    status: b.Status,
    fullyPaidOn: b.FullyPaidOnDate ?? null,
    raw: b,
  };
}

export function pnlRow(r: T.PnlRow): Ins<typeof S.pnlMonths> {
  return {
    month: r.Month,
    monthToDate: !!r.MonthToDate,
    revenue: num(r.Revenue),
    costOfSales: num(r.CostOfSales),
    grossProfit: num(r.GrossProfit),
    salaries: num(r.Salaries),
    rent: num(r.Rent),
    marketing: num(r.Marketing),
    otherOperatingExpenses: num(r.OtherOperatingExpenses),
    netProfit: num(r.NetProfit),
    raw: r,
  };
}

export function employeeRow(e: T.FinanceEmployee & { CrmOwnerId?: string }): Ins<typeof S.employees> {
  return {
    id: e.EmployeeID,
    firstName: e.FirstName,
    lastName: e.LastName,
    department: e.Department,
    jobTitle: e.JobTitle,
    startDate: e.StartDate,
    monthlySalaryAed: num(e.MonthlySalaryAED),
    allowancesAed: num(e.Allowances),
    status: e.Status,
    crmOwnerId: e.CrmOwnerId ?? null,
    raw: e,
  };
}

export function campaignRow(c: T.MarketingCampaign): Ins<typeof S.campaigns> {
  return {
    id: c.id,
    name: c.name,
    channel: c.channel,
    objective: c.objective,
    status: c.status,
    startDate: c.start_date,
    endDate: c.end_date,
    dailyBudgetAed: c.daily_budget_aed == null ? null : num(c.daily_budget_aed),
    raw: c,
  };
}

export function insightRow(i: T.MarketingInsightDaily): Ins<typeof S.campaignInsights> {
  return {
    campaignId: i.campaign_id,
    date: i.date,
    month: i.date.slice(0, 7),
    spendAed: num(i.spend_aed),
    impressions: num(i.impressions),
    clicks: num(i.clicks),
    leads: num(i.leads),
  };
}

/** Sheet rows: header `Owner ID, Account Manager, Team, Target 2026-01, ...`; numbers arrive as text. */
export function targetRows(sheet: T.SheetValues): Ins<typeof S.salesTargets>[] {
  const [header, ...rows] = sheet.values ?? [];
  if (!header) return [];
  const idx = (re: RegExp) => header.findIndex((h) => re.test(h));
  const iOwner = Math.max(0, idx(/owner\s*id/i));
  const iName = idx(/manager|name/i);
  const iTeam = idx(/^team$/i);
  const monthCols = header
    .map((h, i) => ({ i, m: /(\d{4}-\d{2})/.exec(h)?.[1] }))
    .filter((c): c is { i: number; m: string } => !!c.m);
  const out: Ins<typeof S.salesTargets>[] = [];
  for (const r of rows) {
    const ownerId = r[iOwner]?.trim();
    if (!ownerId) continue;
    for (const c of monthCols) {
      const cell = r[c.i];
      if (cell == null || cell.trim() === "") continue;
      out.push({
        ownerId,
        month: c.m,
        ownerName: iName >= 0 ? r[iName] ?? null : null,
        team: iTeam >= 0 ? r[iTeam] ?? null : null,
        targetAed: num(cell),
      });
    }
  }
  return out;
}

export function channelRow(c: T.TeamsChannel): Ins<typeof S.teamsChannels> {
  return { id: c.id, displayName: c.displayName, description: c.description ?? null, raw: c };
}

export function messageRow(m: T.TeamsMessage, channelId: string): Ins<typeof S.teamsMessages> {
  return {
    id: m.id,
    channelId: m.channelId ?? channelId,
    createdAt: m.createdDateTime,
    fromId: m.from?.user?.id ?? null,
    fromName: m.from?.user?.displayName ?? null,
    contentType: m.body?.contentType ?? null,
    content: m.body?.content ?? "",
    importance: m.importance ?? null,
    raw: m,
  };
}
