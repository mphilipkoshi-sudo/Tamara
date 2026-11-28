// Raw shapes returned by the Tamra company APIs (verified against live samples, Nov 2026).
// Only fields we rely on are typed; every record is also stored raw in the DB.

export interface Health {
  ok: boolean;
  company: string;
  data_as_of: string;
}

// ---------- CRM (HubSpot-like) ----------
export interface CrmOwner {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  team: string;
  archived: boolean;
}

export interface CrmObject<P> {
  id: string;
  properties: P;
  createdAt: string;
  archived: boolean;
}

export interface CrmCompanyProps {
  name: string;
  industry: string | null;
  city: string | null;
  country: string | null;
  size: string | null;
  owner_id: string | null;
  lifecycle: string | null;
}

export interface CrmContactProps {
  firstname: string | null;
  lastname: string | null;
  email: string | null;
  jobtitle: string | null;
  company_id: string | null;
  owner_id: string | null;
  lifecyclestage: string | null;
  lead_source: string | null;
  campaign_id: string | null;
}

export type DealStage =
  | "appointmentscheduled"
  | "qualifiedtobuy"
  | "presentationscheduled"
  | "decisionmakerboughtin"
  | "contractsent"
  | "closedwon"
  | "closedlost";

export interface CrmDealProps {
  dealname: string;
  amount: number | null;
  currency: string | null;
  dealstage: DealStage;
  pipeline: string | null;
  closedate: string | null;
  owner_id: string | null;
  company_id: string | null;
  contact_id: string | null;
  campaign_id: string | null;
  lost_reason: string | null;
}

export type CrmCompany = CrmObject<CrmCompanyProps>;
export type CrmContact = CrmObject<CrmContactProps>;
export type CrmDeal = CrmObject<CrmDealProps>;

export interface CrmPage<T> {
  results: T[];
  total?: number;
  paging?: { next?: { after: string; link?: string } };
}

// ---------- ERP (Odoo-like) ----------
export interface ErpPage<T> {
  count: number;
  page: number;
  page_size: number;
  next: number | null;
  results: T[];
}

export interface ErpProduct {
  sku: string;
  name: string;
  category: string;
  supplier_id: string | null;
  unit_cost_aed: number;
  list_price_aed: number;
  on_hand: number;
  reorder_level: number;
  unit_of_measure: string | null;
  active: boolean;
  cost_history?: { from: string; unit_cost_aed: number; reason?: string }[];
  incoming_qty?: number | null;
  incoming_eta?: string | null;
}

export interface ErpSalesOrderLine {
  sku: string;
  product_name: string;
  quantity: number;
  unit_price_aed: number;
  unit_cost_aed: number;
  line_total_aed: number;
}

export interface ErpSalesOrder {
  id: string;
  customer_id: string;
  customer_name: string;
  order_date: string;
  promised_date: string | null;
  delivered_date: string | null;
  status: "delivered" | "to_deliver" | "waiting_stock" | string;
  deal_id: string | null;
  salesperson_id: string | null;
  lines: ErpSalesOrderLine[];
  amount_untaxed_aed: number;
  amount_tax_aed: number;
  amount_total_aed: number;
}

export interface ErpPurchaseOrderLine {
  sku: string;
  quantity: number;
  unit_cost_aed: number;
  line_total_aed: number;
}

export interface ErpPurchaseOrder {
  id: string;
  supplier_id: string;
  supplier_name: string;
  order_date: string;
  expected_date: string | null;
  status: string;
  lines: ErpPurchaseOrderLine[];
  amount_total_aed: number;
}

export interface ErpSupplier {
  id: string;
  name: string;
  country: string | null;
  currency: string | null;
  payment_terms_days: number | null;
  lead_time_days: number | null;
}

export interface ErpCustomer {
  id: string;
  name: string;
  city: string | null;
  country: string | null;
}

// ---------- Finance (Xero-like) ----------
export interface FinancePagination {
  page: number;
  pageSize: number;
  pageCount: number;
  itemCount: number;
}

export interface FinanceInvoice {
  InvoiceID: string;
  InvoiceNumber: string;
  Type: string;
  ContactID: string;
  ContactName: string;
  Reference: string | null;
  Date: string;
  DueDate: string;
  CurrencyCode: string;
  SubTotal: number;
  TotalTax: number;
  Total: number;
  AmountPaid: number;
  AmountDue: number;
  Status: "AUTHORISED" | "PAID" | string;
  FullyPaidOnDate: string | null;
}

export interface FinancePayment {
  PaymentID: string;
  InvoiceID: string;
  InvoiceNumber: string;
  ContactID: string;
  Date: string;
  Amount: number;
  Reference: string | null;
  PaymentType: string;
}

export interface FinanceBill {
  BillID: string;
  Type: string;
  ContactName: string;
  SupplierID: string | null;
  Reference: string | null;
  Date: string;
  DueDate: string;
  CurrencyCode: string;
  Total: number;
  AmountDue: number;
  Status: string;
  FullyPaidOnDate: string | null;
}

export interface PnlRow {
  Month: string; // YYYY-MM
  MonthToDate: boolean;
  Revenue: number;
  CostOfSales: number;
  GrossProfit: number;
  Salaries: number;
  Rent: number;
  Marketing: number;
  OtherOperatingExpenses: number;
  NetProfit: number;
}

export interface PnlReport {
  Reports: { ReportName: string; ReportDate: string; Currency: string; Rows: PnlRow[] }[];
}

export interface FinanceEmployee {
  EmployeeID: string;
  FirstName: string;
  LastName: string;
  Department: string;
  JobTitle: string;
  StartDate: string | null;
  MonthlySalaryAED: number;
  Allowances: number;
  Status: string;
}

// ---------- Marketing ----------
export interface MarketingPage<T> {
  data: T[];
  paging?: { cursors?: { after?: string }; next?: string };
}

export interface MarketingCampaign {
  id: string;
  name: string;
  channel: "google" | "meta" | "linkedin" | string;
  objective: string | null;
  status: string;
  start_date: string | null;
  end_date: string | null;
  daily_budget_aed: number | null;
}

export interface MarketingInsightDaily {
  campaign_id: string;
  date: string;
  spend_aed: number;
  impressions: number;
  clicks: number;
  leads: number;
}

// ---------- Sheets ----------
export interface SheetValues {
  range: string;
  majorDimension: string;
  values: string[][];
}

// ---------- Teams (Graph-like) ----------
export interface TeamsChannel {
  id: string;
  displayName: string;
  description: string | null;
}

export interface TeamsMessage {
  id: string;
  channelId: string;
  createdDateTime: string;
  from: { user: { id: string | null; displayName: string } } | null;
  body: { contentType: string; content: string };
  importance: string;
  mentions?: unknown[];
}

export interface GraphPage<T> {
  value: T[];
  "@odata.nextLink"?: string;
}
