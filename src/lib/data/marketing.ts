import "server-only";

import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import { assertAccess, type SessionUser } from "@/lib/contracts";
import { campaignInsights, campaigns, contacts, deals } from "@/lib/db/schema";
import { type DateRange, type IsoDate, type Month, getDb, n, r2, rangeConds, ratio } from "./_shared";

// Domain "marketing" (CEO only).
// Spend/impressions/clicks/leads come from daily campaign_insights (from/to on insight date).
// Attribution: CRM deals carry campaign_id. Attributed revenue = SUM(amount) of closedwon deals with that
// campaign_id (from/to on close_date). ROAS = attributed revenue / spend. CPL = spend / leads (platform leads).

export interface MarketingFilter extends DateRange {
  channel?: string;
}

export interface CampaignPerformance {
  campaignId: string;
  name: string;
  channel: string;
  objective: string | null;
  status: string | null;
  startDate: IsoDate | null;
  endDate: IsoDate | null;
  dailyBudgetAed: number | null;
  spendAed: number;
  impressions: number;
  clicks: number;
  leads: number; // platform-reported leads
  ctr: number | null; // clicks / impressions
  cpcAed: number | null; // spend / clicks
  cplAed: number | null; // spend / leads
  crmContacts: number; // CRM contacts with this campaign_id (contact created_at in range)
  deals: number; // CRM deals with this campaign_id (all stages, created_at in range)
  wonDeals: number;
  lostDeals: number;
  wonRevenueAed: number;
  /** wonRevenue / spend */
  roas: number | null;
  costPerWonDealAed: number | null;
  /** wonDeals / (wonDeals + lostDeals) for this campaign's deals closed in range */
  winRate: number | null;
}

async function campaignRows(user: SessionUser, f: MarketingFilter): Promise<CampaignPerformance[]> {
  const db = await getDb();
  const ins = await db
    .select({
      campaignId: campaignInsights.campaignId,
      spend: sql<number>`coalesce(sum(${campaignInsights.spendAed}), 0)`,
      impressions: sql<number>`coalesce(sum(${campaignInsights.impressions}), 0)`,
      clicks: sql<number>`coalesce(sum(${campaignInsights.clicks}), 0)`,
      leads: sql<number>`coalesce(sum(${campaignInsights.leads}), 0)`,
    })
    .from(campaignInsights)
    .where(and(...rangeConds(campaignInsights.date, f)))
    .groupBy(campaignInsights.campaignId);
  const closedRange = rangeConds(deals.closeDate, f);
  const inClosed = closedRange.length ? and(...closedRange)! : sql`1 = 1`;
  const createdRange = rangeConds(sql`substr(${deals.createdAt}, 1, 10)`, f);
  const inCreated = createdRange.length ? and(...createdRange)! : sql`1 = 1`;
  const dl = await db
    .select({
      campaignId: deals.campaignId,
      deals: sql<number>`coalesce(sum(case when ${inCreated} then 1 else 0 end), 0)`,
      won: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedwon' and ${inClosed} then 1 else 0 end), 0)`,
      lost: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedlost' and ${inClosed} then 1 else 0 end), 0)`,
      revenue: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedwon' and ${inClosed} then ${deals.amount} end), 0)`,
    })
    .from(deals)
    .where(sql`${deals.campaignId} is not null`)
    .groupBy(deals.campaignId);
  const ct = await db
    .select({ campaignId: contacts.campaignId, c: sql<number>`count(*)` })
    .from(contacts)
    .where(and(sql`${contacts.campaignId} is not null`, ...rangeConds(sql`substr(${contacts.createdAt}, 1, 10)`, f)))
    .groupBy(contacts.campaignId);
  const camps = await db
    .select()
    .from(campaigns)
    .where(f.channel ? eq(campaigns.channel, f.channel) : undefined)
    .orderBy(asc(campaigns.id));

  const im = new Map(ins.map((r) => [r.campaignId, r]));
  const dm = new Map(dl.map((r) => [r.campaignId, r]));
  const cm = new Map(ct.map((r) => [r.campaignId, r]));
  return camps.map((c) => {
    const i = im.get(c.id), d = dm.get(c.id);
    const spend = r2(i?.spend), clicks = n(i?.clicks), impressions = n(i?.impressions), leads = n(i?.leads);
    const won = n(d?.won), lost = n(d?.lost), revenue = r2(d?.revenue);
    return {
      campaignId: c.id,
      name: c.name,
      channel: c.channel,
      objective: c.objective,
      status: c.status,
      startDate: c.startDate,
      endDate: c.endDate,
      dailyBudgetAed: c.dailyBudgetAed,
      spendAed: spend,
      impressions,
      clicks,
      leads,
      ctr: ratio(clicks, impressions),
      cpcAed: clicks ? r2(spend / clicks) : null,
      cplAed: leads ? r2(spend / leads) : null,
      crmContacts: n(cm.get(c.id)?.c),
      deals: n(d?.deals),
      wonDeals: won,
      lostDeals: lost,
      wonRevenueAed: revenue,
      roas: spend ? Math.round((revenue / spend) * 100) / 100 : null,
      costPerWonDealAed: won ? r2(spend / won) : null,
      winRate: ratio(won, won + lost),
    };
  });
}

/** Every campaign (zero rows included) with spend, CPL and CRM-attributed revenue/ROAS. Sorted by spend desc. */
export async function getMarketingByCampaign(user: SessionUser, f: MarketingFilter = {}): Promise<CampaignPerformance[]> {
  assertAccess(user, "marketing");
  return (await campaignRows(user, f)).sort((a, b) => b.spendAed - a.spendAed);
}

export type ChannelPerformance = Omit<CampaignPerformance, "campaignId" | "name" | "objective" | "status" | "startDate" | "endDate" | "dailyBudgetAed"> & {
  campaigns: number;
};

function rollup(rows: CampaignPerformance[]): Omit<ChannelPerformance, "channel"> {
  const s = (k: keyof CampaignPerformance) => rows.reduce((a, r) => a + (r[k] as number), 0);
  const spend = r2(s("spendAed")), clicks = s("clicks"), impressions = s("impressions"), leads = s("leads");
  const won = s("wonDeals"), lost = s("lostDeals"), revenue = r2(s("wonRevenueAed"));
  return {
    campaigns: rows.length,
    spendAed: spend,
    impressions,
    clicks,
    leads,
    ctr: ratio(clicks, impressions),
    cpcAed: clicks ? r2(spend / clicks) : null,
    cplAed: leads ? r2(spend / leads) : null,
    crmContacts: s("crmContacts"),
    deals: s("deals"),
    wonDeals: won,
    lostDeals: lost,
    wonRevenueAed: revenue,
    roas: spend ? Math.round((revenue / spend) * 100) / 100 : null,
    costPerWonDealAed: won ? r2(spend / won) : null,
    winRate: ratio(won, won + lost),
  };
}

/** Same metrics rolled up per channel (google / meta / linkedin), spend desc. */
export async function getMarketingByChannel(user: SessionUser, f: DateRange = {}): Promise<ChannelPerformance[]> {
  assertAccess(user, "marketing");
  const rows = await campaignRows(user, f);
  const by = new Map<string, CampaignPerformance[]>();
  for (const r of rows) by.set(r.channel, [...(by.get(r.channel) ?? []), r]);
  return [...by.entries()].map(([channel, rs]) => ({ channel, ...rollup(rs) })).sort((a, b) => b.spendAed - a.spendAed);
}

/** Totals across all campaigns (optionally one channel). */
export async function getMarketingSummary(user: SessionUser, f: MarketingFilter = {}): Promise<Omit<ChannelPerformance, "channel">> {
  assertAccess(user, "marketing");
  return rollup(await campaignRows(user, f));
}

export interface MarketingMonth {
  month: Month;
  spendAed: number;
  impressions: number;
  clicks: number;
  leads: number;
  cplAed: number | null;
}

/** Spend and leads by insight month. */
export async function getMarketingByMonth(user: SessionUser, f: MarketingFilter = {}): Promise<MarketingMonth[]> {
  assertAccess(user, "marketing");
  const db = await getDb();
  const c: SQL[] = [...rangeConds(campaignInsights.date, f)];
  if (f.channel) c.push(sql`${campaignInsights.campaignId} in (select ${campaigns.id} from ${campaigns} where ${campaigns.channel} = ${f.channel})`);
  const rows = await db
    .select({
      month: campaignInsights.month,
      spend: sql<number>`coalesce(sum(${campaignInsights.spendAed}), 0)`,
      impressions: sql<number>`coalesce(sum(${campaignInsights.impressions}), 0)`,
      clicks: sql<number>`coalesce(sum(${campaignInsights.clicks}), 0)`,
      leads: sql<number>`coalesce(sum(${campaignInsights.leads}), 0)`,
    })
    .from(campaignInsights)
    .where(and(...c))
    .groupBy(campaignInsights.month)
    .orderBy(asc(campaignInsights.month));
  return rows.map((r) => ({
    month: r.month,
    spendAed: r2(r.spend),
    impressions: n(r.impressions),
    clicks: n(r.clicks),
    leads: n(r.leads),
    cplAed: n(r.leads) ? r2(n(r.spend) / n(r.leads)) : null,
  }));
}
