import { Coins, Megaphone, MousePointerClick, Target } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getDataAsOf, getMarketingByCampaign, getMarketingByChannel, getMarketingByMonth, getMarketingSummary } from "@/lib/data";
import { BarChart, ChartCard, DonutChart, LineChart } from "@/components/charts";
import {
  Badge,
  Callout,
  Card,
  CardHeader,
  ChartGrid,
  DateRangePicker,
  FilterBar,
  KpiGrid,
  PageHeader,
  Stack,
  StatTile,
  StatusBadge,
  Table,
  UrlSelect,
  dateRangeFromSearchParams,
  formatAED,
  formatAEDCompact,
  formatDateRange,
  formatNumber,
  formatPercent,
} from "@/components/ui";
import { clip, humanize, oneOf, param, type SearchParams } from "@/components/ceo/params";
import { ExportButton } from "@/components/extras/ExportButton";

export const metadata = { title: "Marketing" };

const CHANNELS = ["google", "meta", "linkedin"] as const;
const CHANNEL_LABEL: Record<string, string> = { google: "Google", meta: "Meta", linkedin: "LinkedIn" };
const CHANNEL_SLOT: Record<string, number> = { google: 3, meta: 5, linkedin: 7 };
const label = (c: string) => CHANNEL_LABEL[c] ?? humanize(c);
const roasText = (r: number | null) => (r === null ? "–" : `${r.toFixed(2)}×`);

export default async function CeoMarketingPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser(["ceo"]);
  const sp = await searchParams;
  const asOf = await getDataAsOf();
  const range = dateRangeFromSearchParams(sp, asOf, "ytd");
  const channel = oneOf(param(sp, "channel"), CHANNELS);
  const f = { from: range.from ?? undefined, to: range.to };
  const shownChannels = channel ? [channel] : [...CHANNELS];

  const [summary, byChannel, campaigns, months, ...perChannelMonths] = await Promise.all([
    getMarketingSummary(user, { ...f, channel }),
    getMarketingByChannel(user, f),
    getMarketingByCampaign(user, { ...f, channel }),
    getMarketingByMonth(user, { ...f, channel }),
    ...shownChannels.map((c) => getMarketingByMonth(user, { ...f, channel: c })),
  ]);

  // Spend by month, one column per channel (stacked: parts of the monthly total).
  const spendByMonth = months.map((m) => {
    const row: Record<string, string | number | null> = { month: m.month };
    shownChannels.forEach((c, i) => {
      row[c] = perChannelMonths[i].find((x) => x.month === m.month)?.spendAed ?? 0;
    });
    return row;
  });
  const periodLabel = range.from ? formatDateRange(range.from, range.to) : "All time";
  const visibleChannels = channel ? byChannel.filter((c) => c.channel === channel) : byChannel;

  return (
    <Stack>
      <PageHeader
        eyebrow="Marketing"
        title="Spend, leads and return"
        description={`Ad spend and platform leads for ${periodLabel}. Return is measured on CRM deals that carry the campaign id.`}
        actions={
          <FilterBar>
            <DateRangePicker asOf={asOf} defaultPreset="ytd" />
            <UrlSelect param="channel" label="Channel" placeholder="All channels" options={CHANNELS.map((c) => ({ value: c, label: label(c) }))} />
            <ExportButton dataset="campaigns" label="Export campaigns" params={{ from: range.from, to: range.to }} />
          </FilterBar>
        }
      />

      <KpiGrid>
        <StatTile label="Ad spend" value={summary.spendAed} format="aed" icon={<Coins />} hint={`${formatNumber(campaigns.filter((c) => c.spendAed > 0).length)} of ${formatNumber(summary.campaigns)} campaigns with spend`} />
        <StatTile label="Leads" value={summary.leads} format="number" icon={<Megaphone />} hint={`CTR ${formatPercent(summary.ctr, 2)} · ${formatNumber(summary.clicks)} clicks`} />
        <StatTile label="Cost per lead" value={summary.cplAed} format="aedExact" icon={<MousePointerClick />} hint={`CPC ${formatAED(summary.cpcAed)}`} />
        <StatTile
          label="Return on ad spend"
          value={roasText(summary.roas)}
          icon={<Target />}
          hint={`${formatAED(summary.wonRevenueAed)} attributed CRM revenue · ${formatNumber(summary.wonDeals)} won`}
        />
      </KpiGrid>

      <Callout tone="info" title="How return is measured">
        Attributed CRM revenue is the value of closed-won deals carrying a campaign id, by close date in the period. It is deal value,
        not invoiced revenue, so very high ratios on search campaigns are expected.
      </Callout>

      <ChartGrid layout="2-1">
        <ChartCard
          title="Spend by month"
          subtitle={channel ? `${label(channel)}, AED` : "Stacked by channel, AED"}
          table={{
            columns: [
              { key: "month", header: "Month", format: "month" },
              ...shownChannels.map((c) => ({ key: c, header: label(c), format: "aed" as const })),
              { key: "total", header: "Total", format: "aed" },
            ],
            rows: spendByMonth.map((r) => ({
              id: String(r.month),
              ...r,
              total: Math.round(shownChannels.reduce((s, c) => s + Number(r[c] ?? 0), 0) * 100) / 100,
            })),
            totals: { total: summary.spendAed },
          }}
        >
          <BarChart
            ariaLabel="Ad spend by month and channel"
            data={spendByMonth}
            categoryKey="month"
            categoryFormat="monthShort"
            valueFormat="aed"
            stacked={!channel}
            series={shownChannels.map((c) => ({ key: c, label: label(c), slot: CHANNEL_SLOT[c] }))}
          />
        </ChartCard>
        <ChartCard title="Spend by channel" subtitle={periodLabel}>
          <DonutChart
            ariaLabel="Share of spend by channel"
            data={visibleChannels.map((c) => ({ name: label(c.channel), value: c.spendAed, slot: CHANNEL_SLOT[c.channel] }))}
            valueFormat="aed"
            centerLabel="Spend"
            centerValue={formatAEDCompact(summary.spendAed)}
            legendPosition="bottom"
            size={180}
          />
        </ChartCard>
      </ChartGrid>

      <ChartGrid layout="2">
        <ChartCard title="Leads by month" subtitle="Platform-reported leads">
          <LineChart
            ariaLabel="Leads by month"
            data={months.map((m) => ({ month: m.month, leads: m.leads }))}
            xKey="month"
            valueFormat="number"
            series={[{ key: "leads", label: "Leads", slot: 1 }]}
          />
        </ChartCard>
        <ChartCard title="Cost per lead by month" subtitle="Spend ÷ leads, AED">
          <LineChart
            ariaLabel="Cost per lead by month"
            data={months.map((m) => ({ month: m.month, cpl: m.cplAed }))}
            xKey="month"
            valueFormat="aedExact"
            series={[{ key: "cpl", label: "Cost per lead", slot: 2 }]}
          />
        </ChartCard>
      </ChartGrid>

      <Card>
        <CardHeader title="Channels" subtitle={`Performance by channel, ${periodLabel}`} />
        <div className="mt-4 border-t border-line">
          <Table
            caption="Marketing performance by channel"
            columns={[
              { key: "channel", header: "Channel", strong: true },
              { key: "spendAed", header: "Spend", format: "aed" },
              { key: "leads", header: "Leads", format: "number", hideBelow: "sm" },
              { key: "cplAed", header: "CPL", format: "aedExact" },
              { key: "wonDeals", header: "Won deals", format: "number", hideBelow: "md" },
              { key: "wonRevenueAed", header: "Attributed revenue", format: "aed", hideBelow: "lg" },
              { key: "roas", header: "ROAS", format: "number1" },
            ]}
            rows={visibleChannels.map((c) => ({ id: c.channel, ...c, channel: label(c.channel), display: { roas: roasText(c.roas) } }))}
            initialSort={{ key: "spendAed", dir: "desc" }}
          />
        </div>
      </Card>

      <Card>
        <CardHeader title="Campaigns" subtitle={`${formatNumber(campaigns.length)} campaigns · spend in the period, won deals by close date`} />
        <div className="mt-4 border-t border-line">
          <Table
            caption="Marketing performance by campaign"
            maxHeight={560}
            columns={[
              { key: "name", header: "Campaign", strong: true },
              { key: "channel", header: "Channel", hideBelow: "md" },
              { key: "status", header: "Status", hideBelow: "lg" },
              { key: "spendAed", header: "Spend", format: "aed" },
              { key: "leads", header: "Leads", format: "number", hideBelow: "sm" },
              { key: "cplAed", header: "CPL", format: "aedExact", hideBelow: "sm" },
              { key: "wonDeals", header: "Won", format: "number", hideBelow: "md" },
              { key: "wonRevenueAed", header: "Attributed revenue", format: "aed", hideBelow: "lg" },
              { key: "roas", header: "ROAS", format: "number1" },
            ]}
            rows={campaigns.map((c) => ({
              id: c.campaignId,
              ...c,
              channel: label(c.channel),
              display: {
                channel: (
                  <Badge tone="neutral" size="sm">
                    {label(c.channel)}
                  </Badge>
                ),
                status: c.status ? <Badge tone={c.status.toLowerCase() === "active" ? "success" : "neutral"}>{humanize(c.status)}</Badge> : undefined,
                roas:
                  c.spendAed > 0 && c.wonDeals === 0 ? <StatusBadge status="serious">No wins</StatusBadge> : roasText(c.roas),
              },
            }))}
            initialSort={{ key: "spendAed", dir: "desc" }}
            totals={{ spendAed: summary.spendAed, leads: summary.leads, wonDeals: summary.wonDeals, wonRevenueAed: summary.wonRevenueAed }}
          />
        </div>
      </Card>

      <ChartCard title="Return on ad spend by campaign" subtitle="Attributed CRM revenue ÷ spend, campaigns with spend in the period">
        <BarChart
          ariaLabel="Return on ad spend by campaign"
          data={campaigns
            .filter((c) => c.spendAed > 0)
            .sort((a, b) => (b.roas ?? 0) - (a.roas ?? 0))
            .map((c) => ({ name: clip(c.name, 30), roas: c.roas ?? 0 }))}
          categoryKey="name"
          orientation="bars"
          valueFormat="number1"
          categoryWidth={220}
          series={[{ key: "roas", label: "ROAS (×)", slot: 3 }]}
        />
      </ChartCard>
    </Stack>
  );
}
