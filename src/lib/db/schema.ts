// Single Drizzle schema for the whole app: Tamra snapshot tables (filled by the sync job) + app tables.
// NOTE: keep in step with the DDL in ./migrate.ts (verified by the schema check in src/lib/sync/verify.ts).
// Dates are ISO text: 'YYYY-MM-DD' (or full ISO timestamps for *_at columns). Money is AED as REAL.
// Not "server-only" on purpose: importing the schema is harmless (types + table objects, no secrets).

import { sqliteTable, text, integer, real, primaryKey, index } from "drizzle-orm/sqlite-core";

const raw = () => text("raw", { mode: "json" }).$type<unknown>();

// ------------------------- CRM -------------------------
export const owners = sqliteTable("owners", {
  id: text("id").primaryKey(), // OWN-101..OWN-106
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  name: text("name").notNull(),
  email: text("email"),
  team: text("team"),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  raw: raw(),
});

export const companies = sqliteTable(
  "companies",
  {
    id: text("id").primaryKey(), // CUS-0001
    name: text("name").notNull(),
    industry: text("industry"),
    city: text("city"),
    country: text("country"),
    size: text("size"),
    ownerId: text("owner_id"),
    lifecycle: text("lifecycle"),
    createdAt: text("created_at"),
    raw: raw(),
  },
  (t) => [index("companies_owner_idx").on(t.ownerId)],
);

export const contacts = sqliteTable(
  "contacts",
  {
    id: text("id").primaryKey(), // CON-00001
    firstName: text("first_name"),
    lastName: text("last_name"),
    email: text("email"),
    jobTitle: text("job_title"),
    companyId: text("company_id"),
    ownerId: text("owner_id"),
    lifecycleStage: text("lifecycle_stage"),
    leadSource: text("lead_source"),
    campaignId: text("campaign_id"),
    createdAt: text("created_at"),
    createdMonth: text("created_month"), // YYYY-MM
    raw: raw(),
  },
  (t) => [
    index("contacts_campaign_idx").on(t.campaignId),
    index("contacts_source_idx").on(t.leadSource),
    index("contacts_owner_idx").on(t.ownerId),
  ],
);

export const deals = sqliteTable(
  "deals",
  {
    id: text("id").primaryKey(), // DEAL-00001
    dealName: text("deal_name").notNull(),
    amount: real("amount").notNull().default(0),
    currency: text("currency"),
    dealStage: text("deal_stage").notNull(),
    pipeline: text("pipeline"),
    isOpen: integer("is_open", { mode: "boolean" }).notNull(),
    closeDate: text("close_date"), // null for open deals
    closeMonth: text("close_month"), // YYYY-MM
    ownerId: text("owner_id"),
    companyId: text("company_id"),
    contactId: text("contact_id"),
    campaignId: text("campaign_id"),
    lostReason: text("lost_reason"),
    createdAt: text("created_at"),
    createdMonth: text("created_month"),
    raw: raw(),
  },
  (t) => [
    index("deals_stage_idx").on(t.dealStage),
    index("deals_owner_idx").on(t.ownerId),
    index("deals_company_idx").on(t.companyId),
    index("deals_campaign_idx").on(t.campaignId),
    index("deals_close_idx").on(t.closeDate),
  ],
);

// ------------------------- ERP -------------------------
export const products = sqliteTable("products", {
  sku: text("sku").primaryKey(),
  name: text("name").notNull(),
  category: text("category"),
  supplierId: text("supplier_id"),
  unitCostAed: real("unit_cost_aed").notNull(),
  listPriceAed: real("list_price_aed").notNull(),
  onHand: integer("on_hand").notNull(),
  reorderLevel: integer("reorder_level").notNull(),
  unitOfMeasure: text("unit_of_measure"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  incomingQty: integer("incoming_qty"),
  incomingEta: text("incoming_eta"),
  raw: raw(),
});

export const salesOrders = sqliteTable(
  "sales_orders",
  {
    id: text("id").primaryKey(), // SO-00001
    customerId: text("customer_id"),
    customerName: text("customer_name"),
    orderDate: text("order_date").notNull(),
    orderMonth: text("order_month").notNull(),
    promisedDate: text("promised_date"),
    deliveredDate: text("delivered_date"),
    status: text("status").notNull(), // delivered | to_deliver | waiting_stock
    dealId: text("deal_id"),
    salespersonId: text("salesperson_id"),
    amountUntaxedAed: real("amount_untaxed_aed").notNull(),
    amountTaxAed: real("amount_tax_aed").notNull(),
    amountTotalAed: real("amount_total_aed").notNull(),
    lineCount: integer("line_count").notNull(),
    raw: raw(),
  },
  (t) => [index("so_status_idx").on(t.status), index("so_customer_idx").on(t.customerId)],
);

export const salesOrderLines = sqliteTable(
  "sales_order_lines",
  {
    orderId: text("order_id").notNull(),
    lineNo: integer("line_no").notNull(),
    sku: text("sku").notNull(),
    productName: text("product_name"),
    quantity: real("quantity").notNull(),
    unitPriceAed: real("unit_price_aed").notNull(),
    unitCostAed: real("unit_cost_aed").notNull(),
    lineTotalAed: real("line_total_aed").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.lineNo] }), index("sol_sku_idx").on(t.sku)],
);

export const purchaseOrders = sqliteTable("purchase_orders", {
  id: text("id").primaryKey(), // PO-00001
  supplierId: text("supplier_id"),
  supplierName: text("supplier_name"),
  orderDate: text("order_date").notNull(),
  expectedDate: text("expected_date"),
  status: text("status").notNull(), // received | confirmed
  amountTotalAed: real("amount_total_aed").notNull(),
  note: text("note"),
  raw: raw(),
});

export const purchaseOrderLines = sqliteTable(
  "purchase_order_lines",
  {
    orderId: text("order_id").notNull(),
    lineNo: integer("line_no").notNull(),
    sku: text("sku").notNull(),
    quantity: real("quantity").notNull(),
    unitCostAed: real("unit_cost_aed").notNull(),
    lineTotalAed: real("line_total_aed").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.lineNo] }), index("pol_sku_idx").on(t.sku)],
);

export const suppliers = sqliteTable("suppliers", {
  id: text("id").primaryKey(), // SUP-01
  name: text("name").notNull(),
  country: text("country"),
  currency: text("currency"),
  paymentTermsDays: integer("payment_terms_days"),
  leadTimeDays: integer("lead_time_days"),
  raw: raw(),
});

export const erpCustomers = sqliteTable("erp_customers", {
  id: text("id").primaryKey(), // CUS-0001
  name: text("name").notNull(),
  city: text("city"),
  country: text("country"),
  raw: raw(),
});

// ------------------------- Finance -------------------------
export const invoices = sqliteTable(
  "invoices",
  {
    id: text("id").primaryKey(), // InvoiceID INV-00001
    invoiceNumber: text("invoice_number"),
    type: text("type"),
    contactId: text("contact_id"),
    contactName: text("contact_name"),
    reference: text("reference"), // sales order id
    date: text("date").notNull(),
    month: text("month").notNull(),
    dueDate: text("due_date").notNull(),
    currency: text("currency"),
    subTotal: real("sub_total").notNull(),
    totalTax: real("total_tax").notNull(),
    total: real("total").notNull(),
    amountPaid: real("amount_paid").notNull(),
    amountDue: real("amount_due").notNull(),
    status: text("status").notNull(), // AUTHORISED (unpaid) | PAID
    fullyPaidOn: text("fully_paid_on"),
    raw: raw(),
  },
  (t) => [index("inv_status_idx").on(t.status), index("inv_contact_idx").on(t.contactId), index("inv_due_idx").on(t.dueDate)],
);

export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(), // PAY-00001
    invoiceId: text("invoice_id"),
    invoiceNumber: text("invoice_number"),
    contactId: text("contact_id"),
    date: text("date").notNull(),
    month: text("month").notNull(),
    amount: real("amount").notNull(),
    reference: text("reference"),
    paymentType: text("payment_type"),
    raw: raw(),
  },
  (t) => [index("pay_month_idx").on(t.month)],
);

export const bills = sqliteTable("bills", {
  id: text("id").primaryKey(), // BILL-00001
  type: text("type"),
  contactName: text("contact_name"),
  supplierId: text("supplier_id"),
  reference: text("reference"), // purchase order id
  date: text("date").notNull(),
  month: text("month").notNull(),
  dueDate: text("due_date").notNull(),
  currency: text("currency"),
  total: real("total").notNull(),
  amountDue: real("amount_due").notNull(),
  status: text("status").notNull(),
  fullyPaidOn: text("fully_paid_on"),
  raw: raw(),
});

export const pnlMonths = sqliteTable("pnl_months", {
  month: text("month").primaryKey(), // YYYY-MM
  monthToDate: integer("month_to_date", { mode: "boolean" }).notNull(),
  revenue: real("revenue").notNull(),
  costOfSales: real("cost_of_sales").notNull(),
  grossProfit: real("gross_profit").notNull(),
  salaries: real("salaries").notNull(),
  rent: real("rent").notNull(),
  marketing: real("marketing").notNull(),
  otherOperatingExpenses: real("other_operating_expenses").notNull(),
  netProfit: real("net_profit").notNull(),
  raw: raw(),
});

// Payroll domain (finance.payroll scope): never expose to sales.
export const employees = sqliteTable("employees", {
  id: text("id").primaryKey(), // EMP-001
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  department: text("department"),
  jobTitle: text("job_title"),
  startDate: text("start_date"),
  monthlySalaryAed: real("monthly_salary_aed").notNull(),
  allowancesAed: real("allowances_aed").notNull(),
  status: text("status"),
  crmOwnerId: text("crm_owner_id"),
  raw: raw(),
});

// ------------------------- Marketing -------------------------
export const campaigns = sqliteTable("campaigns", {
  id: text("id").primaryKey(), // CMP-0001
  name: text("name").notNull(),
  channel: text("channel").notNull(), // google | meta | linkedin
  objective: text("objective"),
  status: text("status"),
  startDate: text("start_date"),
  endDate: text("end_date"),
  dailyBudgetAed: real("daily_budget_aed"),
  raw: raw(),
});

export const campaignInsights = sqliteTable(
  "campaign_insights",
  {
    campaignId: text("campaign_id").notNull(),
    date: text("date").notNull(),
    month: text("month").notNull(),
    spendAed: real("spend_aed").notNull(),
    impressions: integer("impressions").notNull(),
    clicks: integer("clicks").notNull(),
    leads: integer("leads").notNull(),
  },
  (t) => [primaryKey({ columns: [t.campaignId, t.date] }), index("ins_date_idx").on(t.date)],
);

// ------------------------- Sheets -------------------------
export const salesTargets = sqliteTable(
  "sales_targets",
  {
    ownerId: text("owner_id").notNull(),
    month: text("month").notNull(), // YYYY-MM
    ownerName: text("owner_name"),
    team: text("team"),
    targetAed: real("target_aed").notNull(),
  },
  (t) => [primaryKey({ columns: [t.ownerId, t.month] })],
);

// ------------------------- Teams -------------------------
export const teamsChannels = sqliteTable("teams_channels", {
  id: text("id").primaryKey(),
  displayName: text("display_name").notNull(),
  description: text("description"),
  raw: raw(),
});

export const teamsMessages = sqliteTable(
  "teams_messages",
  {
    id: text("id").primaryKey(),
    channelId: text("channel_id").notNull(),
    createdAt: text("created_at").notNull(),
    fromId: text("from_id"),
    fromName: text("from_name"),
    contentType: text("content_type"),
    content: text("content").notNull(),
    importance: text("importance"),
    raw: raw(),
  },
  (t) => [index("msg_channel_idx").on(t.channelId, t.createdAt)],
);

// ------------------------- Sync bookkeeping -------------------------
export type SyncCounts = Record<string, number>;

export const syncRuns = sqliteTable("sync_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  startedAt: text("started_at").notNull(),
  finishedAt: text("finished_at"),
  status: text("status").$type<"running" | "success" | "failed">().notNull(),
  trigger: text("trigger"), // cli | cron
  counts: text("counts", { mode: "json" }).$type<SyncCounts>(),
  dataAsOf: text("data_as_of"),
  apiRequests: integer("api_requests"),
  error: text("error"),
});

// ------------------------- App tables (never touched by the sync) -------------------------
export const users = sqliteTable("users", {
  id: text("id").primaryKey(), // uuid
  email: text("email").notNull().unique(), // store lower-cased
  name: text("name").notNull(),
  role: text("role").$type<"ceo" | "sales">().notNull(),
  ownerId: text("owner_id"), // CRM owner id for account managers
  passwordHash: text("password_hash").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
  lastLoginAt: text("last_login_at"),
});

export const auditEvents = sqliteTable(
  "audit_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    at: text("at").notNull(), // ISO timestamp
    userId: text("user_id"),
    type: text("type").notNull(), // AuditEventType
    detail: text("detail", { mode: "json" }).$type<Record<string, unknown>>(),
    ip: text("ip"),
  },
  (t) => [index("audit_at_idx").on(t.at), index("audit_type_idx").on(t.type)],
);

export const schemaMeta = sqliteTable("schema_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type AuditEventRow = typeof auditEvents.$inferSelect;
export type SyncRunRow = typeof syncRuns.$inferSelect;
