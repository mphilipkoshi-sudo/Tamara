import "server-only";

import { and, asc, desc, eq, inArray, like, or, sql, type SQL } from "drizzle-orm";
import { assertAccess, type SessionUser } from "@/lib/contracts";
import { campaigns, companies, contacts, deals, owners } from "@/lib/db/schema";
import {
  DEAL_STAGES,
  type DateRange,
  type DealStage,
  type IsoDate,
  type Month,
  type Page,
  effectiveOwnerId,
  getDb,
  n,
  paging,
  r2,
  rangeConds,
  ratio,
  toPage,
} from "./_shared";

// All CRM functions: domain "crm" (CEO + sales).
// Period filters (from/to, inclusive ISO dates) apply to deals.close_date for won/lost figures.

export interface CrmFilter extends DateRange {
  ownerId?: string;
}

function dealConds(user: SessionUser, f: CrmFilter | undefined, opts: { period: boolean }): SQL[] {
  const out: SQL[] = [];
  const owner = effectiveOwnerId(user, f?.ownerId);
  if (owner) out.push(eq(deals.ownerId, owner));
  if (opts.period) out.push(...rangeConds(deals.closeDate, f));
  return out;
}

const wonAmt = sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedwon' then ${deals.amount} end), 0)`;
const wonCnt = sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedwon' then 1 else 0 end), 0)`;
const lostAmt = sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedlost' then ${deals.amount} end), 0)`;
const lostCnt = sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedlost' then 1 else 0 end), 0)`;
const openAmt = sql<number>`coalesce(sum(case when ${deals.isOpen} = 1 then ${deals.amount} end), 0)`;
const openCnt = sql<number>`coalesce(sum(case when ${deals.isOpen} = 1 then 1 else 0 end), 0)`;

// ---------------------------------------------------------------------------

export interface OwnerInfo {
  id: string;
  name: string;
  email: string | null;
  team: string | null;
}

export async function listOwners(user: SessionUser): Promise<OwnerInfo[]> {
  assertAccess(user, "crm");
  const db = await getDb();
  const owner = effectiveOwnerId(user);
  return db
    .select({ id: owners.id, name: owners.name, email: owners.email, team: owners.team })
    .from(owners)
    .where(owner ? eq(owners.id, owner) : undefined)
    .orderBy(asc(owners.id));
}

export interface CrmSummary {
  openDeals: number;
  openAmount: number;
  wonDeals: number;
  wonAmount: number;
  lostDeals: number;
  lostAmount: number;
  /** won / (won + lost), by count, for deals closed in the period. null if none closed. */
  winRate: number | null;
  /** wonAmount / (wonAmount + lostAmount). */
  winRateByAmount: number | null;
  avgWonDealAmount: number | null;
  totalDeals: number;
}

/** Headline CRM KPIs. Open figures are the current snapshot (no period); won/lost respect from/to on close_date. */
export async function getCrmSummary(user: SessionUser, f: CrmFilter = {}): Promise<CrmSummary> {
  assertAccess(user, "crm");
  const db = await getDb();
  const [open] = await db
    .select({ c: openCnt, a: openAmt, total: sql<number>`count(*)` })
    .from(deals)
    .where(and(...dealConds(user, f, { period: false })));
  const [closed] = await db
    .select({ wc: wonCnt, wa: wonAmt, lc: lostCnt, la: lostAmt })
    .from(deals)
    .where(and(...dealConds(user, f, { period: true })));
  const wc = n(closed.wc), lc = n(closed.lc), wa = r2(closed.wa), la = r2(closed.la);
  return {
    openDeals: n(open.c),
    openAmount: r2(open.a),
    wonDeals: wc,
    wonAmount: wa,
    lostDeals: lc,
    lostAmount: la,
    winRate: ratio(wc, wc + lc),
    winRateByAmount: ratio(wa, wa + la),
    avgWonDealAmount: wc ? r2(wa / wc) : null,
    totalDeals: n(open.total),
  };
}

export interface StageRow {
  stage: DealStage;
  label: string;
  order: number;
  isOpen: boolean;
  count: number;
  amount: number;
}

/**
 * Deals per stage, all 7 stages in pipeline order (zero rows included).
 * Open stages are the current pipeline snapshot; closedwon/closedlost respect from/to on close_date.
 */
export async function getPipelineByStage(user: SessionUser, f: CrmFilter = {}): Promise<StageRow[]> {
  assertAccess(user, "crm");
  const db = await getDb();
  const ownerConds = dealConds(user, f, { period: false });
  const periodConds = rangeConds(deals.closeDate, f);
  const closedCond = periodConds.length ? and(...periodConds) : sql`1 = 1`;
  const rows = await db
    .select({ stage: deals.dealStage, count: sql<number>`count(*)`, amount: sql<number>`coalesce(sum(${deals.amount}), 0)` })
    .from(deals)
    .where(and(...ownerConds, or(eq(deals.isOpen, true), closedCond)))
    .groupBy(deals.dealStage);
  const by = new Map(rows.map((r) => [r.stage, r]));
  return DEAL_STAGES.map((s, i) => ({
    stage: s.stage,
    label: s.label,
    order: i + 1,
    isOpen: s.isOpen,
    count: n(by.get(s.stage)?.count),
    amount: r2(by.get(s.stage)?.amount),
  }));
}

export interface WonLostMonth {
  month: Month;
  wonCount: number;
  wonAmount: number;
  lostCount: number;
  lostAmount: number;
  winRate: number | null;
}

/** Won and lost deals by close month (YYYY-MM), ascending. Months with no closes are omitted. */
export async function getWonLostByMonth(user: SessionUser, f: CrmFilter = {}): Promise<WonLostMonth[]> {
  assertAccess(user, "crm");
  const db = await getDb();
  const rows = await db
    .select({ month: deals.closeMonth, wc: wonCnt, wa: wonAmt, lc: lostCnt, la: lostAmt })
    .from(deals)
    .where(and(eq(deals.isOpen, false), ...dealConds(user, f, { period: true })))
    .groupBy(deals.closeMonth)
    .orderBy(asc(deals.closeMonth));
  return rows.map((r) => ({
    month: r.month ?? "",
    wonCount: n(r.wc),
    wonAmount: r2(r.wa),
    lostCount: n(r.lc),
    lostAmount: r2(r.la),
    winRate: ratio(n(r.wc), n(r.wc) + n(r.lc)),
  }));
}

export interface WinRate {
  won: number;
  lost: number;
  wonAmount: number;
  lostAmount: number;
  winRate: number | null;
  winRateByAmount: number | null;
}

export async function getWinRate(user: SessionUser, f: CrmFilter = {}): Promise<WinRate> {
  const s = await getCrmSummary(user, f);
  return {
    won: s.wonDeals,
    lost: s.lostDeals,
    wonAmount: s.wonAmount,
    lostAmount: s.lostAmount,
    winRate: s.winRate,
    winRateByAmount: s.winRateByAmount,
  };
}

export interface OwnerPerformance {
  ownerId: string;
  ownerName: string;
  team: string | null;
  openCount: number;
  openAmount: number;
  wonCount: number;
  wonAmount: number;
  lostCount: number;
  lostAmount: number;
  winRate: number | null;
  avgWonDealAmount: number | null;
}

/** Per account manager. Open = snapshot; won/lost respect from/to on close_date. Sorted by wonAmount desc. */
export async function getDealsByOwner(user: SessionUser, f: CrmFilter = {}): Promise<OwnerPerformance[]> {
  assertAccess(user, "crm");
  const db = await getDb();
  const ownerConds = dealConds(user, f, { period: false });
  const periodConds = rangeConds(deals.closeDate, f);
  const inPeriod = periodConds.length ? and(...periodConds)! : sql`1 = 1`;
  const rows = await db
    .select({
      ownerId: deals.ownerId,
      ownerName: owners.name,
      team: owners.team,
      oc: openCnt,
      oa: openAmt,
      wc: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedwon' and ${inPeriod} then 1 else 0 end), 0)`,
      wa: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedwon' and ${inPeriod} then ${deals.amount} end), 0)`,
      lc: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedlost' and ${inPeriod} then 1 else 0 end), 0)`,
      la: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedlost' and ${inPeriod} then ${deals.amount} end), 0)`,
    })
    .from(deals)
    .leftJoin(owners, eq(owners.id, deals.ownerId))
    .where(and(...ownerConds))
    .groupBy(deals.ownerId);
  return rows
    .map((r) => {
      const wc = n(r.wc), lc = n(r.lc), wa = r2(r.wa);
      return {
        ownerId: r.ownerId ?? "",
        ownerName: r.ownerName ?? r.ownerId ?? "Unassigned",
        team: r.team,
        openCount: n(r.oc),
        openAmount: r2(r.oa),
        wonCount: wc,
        wonAmount: wa,
        lostCount: lc,
        lostAmount: r2(r.la),
        winRate: ratio(wc, wc + lc),
        avgWonDealAmount: wc ? r2(wa / wc) : null,
      };
    })
    .sort((a, b) => b.wonAmount - a.wonAmount);
}

export interface CompanyPerformance {
  companyId: string;
  companyName: string;
  industry: string | null;
  city: string | null;
  country: string | null;
  ownerId: string | null;
  dealCount: number;
  openCount: number;
  openAmount: number;
  wonCount: number;
  wonAmount: number;
  lostCount: number;
  lastWonDate: IsoDate | null;
}

async function companyAgg(user: SessionUser, f: CrmFilter & { limit?: number; onlyWon?: boolean }, orderBy: "won" | "deals") {
  const db = await getDb();
  const ownerConds = dealConds(user, f, { period: false });
  const periodConds = rangeConds(deals.closeDate, f);
  const inPeriod = periodConds.length ? and(...periodConds)! : sql`1 = 1`;
  const wa = sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedwon' and ${inPeriod} then ${deals.amount} end), 0)`;
  const q = db
    .select({
      companyId: deals.companyId,
      companyName: companies.name,
      industry: companies.industry,
      city: companies.city,
      country: companies.country,
      ownerId: companies.ownerId,
      dealCount: sql<number>`count(*)`,
      oc: openCnt,
      oa: openAmt,
      wc: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedwon' and ${inPeriod} then 1 else 0 end), 0)`,
      wa,
      lc: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedlost' and ${inPeriod} then 1 else 0 end), 0)`,
      lastWon: sql<string | null>`max(case when ${deals.dealStage} = 'closedwon' then ${deals.closeDate} end)`,
    })
    .from(deals)
    .leftJoin(companies, eq(companies.id, deals.companyId))
    .where(and(...ownerConds))
    .groupBy(deals.companyId)
    .having(f.onlyWon ? sql`${wa} > 0` : undefined)
    .orderBy(orderBy === "won" ? desc(wa) : desc(sql`count(*)`))
    .limit(Math.min(500, Math.max(1, f.limit ?? 20)));
  const rows = await q;
  return rows.map(
    (r): CompanyPerformance => ({
      companyId: r.companyId ?? "",
      companyName: r.companyName ?? r.companyId ?? "Unknown",
      industry: r.industry,
      city: r.city,
      country: r.country,
      ownerId: r.ownerId,
      dealCount: n(r.dealCount),
      openCount: n(r.oc),
      openAmount: r2(r.oa),
      wonCount: n(r.wc),
      wonAmount: r2(r.wa),
      lostCount: n(r.lc),
      lastWonDate: r.lastWon,
    }),
  );
}

/** Deals grouped by company, ordered by deal count desc. `limit` default 20 (max 500). */
export async function getDealsByCompany(user: SessionUser, f: CrmFilter & { limit?: number } = {}): Promise<CompanyPerformance[]> {
  assertAccess(user, "crm");
  return companyAgg(user, f, "deals");
}

/** Top customers by closed-won amount (deals closed in from/to). `limit` default 10. */
export async function getTopCustomers(user: SessionUser, f: CrmFilter & { limit?: number } = {}): Promise<CompanyPerformance[]> {
  assertAccess(user, "crm");
  return companyAgg(user, { ...f, limit: f.limit ?? 10, onlyWon: true }, "won");
}

export interface LostReasonRow {
  reason: string;
  count: number;
  amount: number;
  /** share of lost deals by count */
  share: number | null;
}

/** closedlost deals by lost_reason (null shown as "Not recorded"), count desc. */
export async function getLostReasons(user: SessionUser, f: CrmFilter = {}): Promise<LostReasonRow[]> {
  assertAccess(user, "crm");
  const db = await getDb();
  const rows = await db
    .select({ reason: deals.lostReason, count: sql<number>`count(*)`, amount: sql<number>`coalesce(sum(${deals.amount}), 0)` })
    .from(deals)
    .where(and(eq(deals.dealStage, "closedlost"), ...dealConds(user, f, { period: true })))
    .groupBy(deals.lostReason)
    .orderBy(desc(sql`count(*)`));
  const total = rows.reduce((s, r) => s + n(r.count), 0);
  return rows.map((r) => ({ reason: r.reason ?? "Not recorded", count: n(r.count), amount: r2(r.amount), share: ratio(n(r.count), total) }));
}

// ---------------------------------------------------------------------------
// Deals list

export type DealSort = "closeDate" | "amount" | "createdAt" | "dealName" | "stage";

export interface DealFilters extends DateRange {
  ownerId?: string;
  stage?: DealStage | DealStage[];
  /** "open" = the 5 open stages; "won"; "lost"; "closed" = won or lost */
  status?: "open" | "won" | "lost" | "closed";
  companyId?: string;
  campaignId?: string;
  /** case-insensitive substring on deal name or company name */
  search?: string;
  minAmount?: number;
  maxAmount?: number;
  /** from/to apply to close_date; createdFrom/createdTo to created_at */
  createdFrom?: IsoDate;
  createdTo?: IsoDate;
  page?: number;
  pageSize?: number;
  sort?: DealSort;
  dir?: "asc" | "desc";
}

export interface DealRow {
  id: string;
  dealName: string;
  amount: number;
  stage: DealStage;
  stageLabel: string;
  isOpen: boolean;
  closeDate: IsoDate | null;
  createdAt: string | null;
  ownerId: string | null;
  ownerName: string | null;
  companyId: string | null;
  companyName: string | null;
  contactId: string | null;
  campaignId: string | null;
  lostReason: string | null;
}

const stageLabel = (s: string) => DEAL_STAGES.find((x) => x.stage === s)?.label ?? s;

function dealListConds(user: SessionUser, f: DealFilters): SQL[] {
  const c: SQL[] = dealConds(user, f, { period: true });
  if (f.stage) c.push(Array.isArray(f.stage) ? inArray(deals.dealStage, f.stage) : eq(deals.dealStage, f.stage));
  if (f.status === "open") c.push(eq(deals.isOpen, true));
  if (f.status === "won") c.push(eq(deals.dealStage, "closedwon"));
  if (f.status === "lost") c.push(eq(deals.dealStage, "closedlost"));
  if (f.status === "closed") c.push(eq(deals.isOpen, false));
  if (f.companyId) c.push(eq(deals.companyId, f.companyId));
  if (f.campaignId) c.push(eq(deals.campaignId, f.campaignId));
  if (f.minAmount != null) c.push(sql`${deals.amount} >= ${f.minAmount}`);
  if (f.maxAmount != null) c.push(sql`${deals.amount} <= ${f.maxAmount}`);
  c.push(...rangeConds(sql`substr(${deals.createdAt}, 1, 10)`, { from: f.createdFrom, to: f.createdTo }));
  if (f.search?.trim()) {
    const q = `%${f.search.trim().replace(/[%_]/g, "")}%`;
    c.push(or(like(deals.dealName, q), like(companies.name, q))!);
  }
  return c;
}

/** Paged, filtered deals list. Default sort closeDate desc (open deals, which have no close date, last). */
export async function listDeals(user: SessionUser, f: DealFilters = {}): Promise<Page<DealRow>> {
  assertAccess(user, "crm");
  const db = await getDb();
  const { page, pageSize, offset } = paging(f.page, f.pageSize);
  const where = and(...dealListConds(user, f));
  const sortCol = {
    closeDate: deals.closeDate,
    amount: deals.amount,
    createdAt: deals.createdAt,
    dealName: deals.dealName,
    stage: deals.dealStage,
  }[f.sort ?? "closeDate"];
  const dir = f.dir === "asc" ? asc : desc;
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)` })
    .from(deals)
    .leftJoin(companies, eq(companies.id, deals.companyId))
    .where(where);
  const rows = await db
    .select({
      id: deals.id,
      dealName: deals.dealName,
      amount: deals.amount,
      stage: deals.dealStage,
      isOpen: deals.isOpen,
      closeDate: deals.closeDate,
      createdAt: deals.createdAt,
      ownerId: deals.ownerId,
      ownerName: owners.name,
      companyId: deals.companyId,
      companyName: companies.name,
      contactId: deals.contactId,
      campaignId: deals.campaignId,
      lostReason: deals.lostReason,
    })
    .from(deals)
    .leftJoin(companies, eq(companies.id, deals.companyId))
    .leftJoin(owners, eq(owners.id, deals.ownerId))
    .where(where)
    .orderBy(sql`${sortCol} is null`, dir(sortCol), asc(deals.id))
    .limit(pageSize)
    .offset(offset);
  return toPage(
    rows.map((r) => ({ ...r, amount: r2(r.amount), stage: r.stage as DealStage, stageLabel: stageLabel(r.stage) })),
    n(total),
    page,
    pageSize,
  );
}

/** One deal (or null). Respects owner restriction policy. */
export async function getDeal(user: SessionUser, id: string): Promise<DealRow | null> {
  assertAccess(user, "crm");
  const db = await getDb();
  const owner = effectiveOwnerId(user);
  const rows = await db
    .select({
      id: deals.id,
      dealName: deals.dealName,
      amount: deals.amount,
      stage: deals.dealStage,
      isOpen: deals.isOpen,
      closeDate: deals.closeDate,
      createdAt: deals.createdAt,
      ownerId: deals.ownerId,
      ownerName: owners.name,
      companyId: deals.companyId,
      companyName: companies.name,
      contactId: deals.contactId,
      campaignId: deals.campaignId,
      lostReason: deals.lostReason,
    })
    .from(deals)
    .leftJoin(companies, eq(companies.id, deals.companyId))
    .leftJoin(owners, eq(owners.id, deals.ownerId))
    .where(and(eq(deals.id, id), owner ? eq(deals.ownerId, owner) : undefined))
    .limit(1);
  const r = rows[0];
  return r ? { ...r, amount: r2(r.amount), stage: r.stage as DealStage, stageLabel: stageLabel(r.stage) } : null;
}

export interface CompanyOption {
  id: string;
  name: string;
  ownerId: string | null;
}

/** id/name list for filter dropdowns. */
export async function listCompanies(user: SessionUser): Promise<CompanyOption[]> {
  assertAccess(user, "crm");
  const db = await getDb();
  const owner = effectiveOwnerId(user);
  return db
    .select({ id: companies.id, name: companies.name, ownerId: companies.ownerId })
    .from(companies)
    .where(owner ? eq(companies.ownerId, owner) : undefined)
    .orderBy(asc(companies.name));
}

// ---------------------------------------------------------------------------
// Contacts / leads

export interface ContactsFilter extends DateRange {
  ownerId?: string;
}

export interface LeadSourceRow {
  leadSource: string;
  contacts: number;
  leads: number;
  opportunities: number;
  customers: number;
  /** customers / contacts */
  customerRate: number | null;
}

function contactConds(user: SessionUser, f: ContactsFilter): SQL[] {
  const c: SQL[] = [];
  const owner = effectiveOwnerId(user, f.ownerId);
  if (owner) c.push(eq(contacts.ownerId, owner));
  c.push(...rangeConds(sql`substr(${contacts.createdAt}, 1, 10)`, f));
  return c;
}

const lifecycleCounts = {
  contacts: sql<number>`count(*)`,
  leads: sql<number>`coalesce(sum(case when ${contacts.lifecycleStage} = 'lead' then 1 else 0 end), 0)`,
  opportunities: sql<number>`coalesce(sum(case when ${contacts.lifecycleStage} = 'opportunity' then 1 else 0 end), 0)`,
  customers: sql<number>`coalesce(sum(case when ${contacts.lifecycleStage} = 'customer' then 1 else 0 end), 0)`,
};

/** Contacts by lead_source (google/meta/linkedin...), with lifecycle split. from/to filter contact created_at. */
export async function getContactsByLeadSource(user: SessionUser, f: ContactsFilter = {}): Promise<LeadSourceRow[]> {
  assertAccess(user, "crm");
  const db = await getDb();
  const rows = await db
    .select({ leadSource: contacts.leadSource, ...lifecycleCounts })
    .from(contacts)
    .where(and(...contactConds(user, f)))
    .groupBy(contacts.leadSource)
    .orderBy(desc(sql`count(*)`));
  return rows.map((r) => ({
    leadSource: r.leadSource ?? "unknown",
    contacts: n(r.contacts),
    leads: n(r.leads),
    opportunities: n(r.opportunities),
    customers: n(r.customers),
    customerRate: ratio(n(r.customers), n(r.contacts)),
  }));
}

export interface ContactsByCampaignRow extends LeadSourceRow {
  campaignId: string | null;
  campaignName: string | null;
  channel: string | null;
}

/** Contacts by campaign_id (campaign name/channel joined; no spend, so safe for sales). */
export async function getContactsByCampaign(user: SessionUser, f: ContactsFilter = {}): Promise<ContactsByCampaignRow[]> {
  assertAccess(user, "crm");
  const db = await getDb();
  const rows = await db
    .select({
      campaignId: contacts.campaignId,
      campaignName: campaigns.name,
      channel: campaigns.channel,
      leadSource: sql<string | null>`max(${contacts.leadSource})`,
      ...lifecycleCounts,
    })
    .from(contacts)
    .leftJoin(campaigns, eq(campaigns.id, contacts.campaignId))
    .where(and(...contactConds(user, f)))
    .groupBy(contacts.campaignId)
    .orderBy(desc(sql`count(*)`));
  return rows.map((r) => ({
    campaignId: r.campaignId,
    campaignName: r.campaignName,
    channel: r.channel,
    leadSource: r.leadSource ?? "unknown",
    contacts: n(r.contacts),
    leads: n(r.leads),
    opportunities: n(r.opportunities),
    customers: n(r.customers),
    customerRate: ratio(n(r.customers), n(r.contacts)),
  }));
}
