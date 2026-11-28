import { ArrowRight, Banknote, CircleDollarSign, Clock, Kanban, Landmark, Percent, Receipt, TrendingUp } from "lucide-react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import {
  getCollectionsByMonth,
  getCrmSummary,
  getDataAsOf,
  getLastSync,
  getDso,
  getLatestMessages,
  getPipelineByStage,
  getPnlByMonth,
  getPnlTotals,
  getReceivablesSummary,
  getTopCustomersByInvoiced,
  getWinRate,
} from "@/lib/data";
import { BarChart, ChartCard, FunnelChart, LineChart, Sparkline } from "@/components/charts";
import {
  ButtonLink,
  Card,
  ChartGrid,
  EmptyState,
  KpiGrid,
  PageHeader,
  SectionHeader,
  Stack,
  StatTile,
  computeDelta,
  formatAED,
  formatDate,
  formatMonth,
  formatNumber,
  formatPercent,
} from "@/components/ui";
import { MessageFeed } from "@/components/ceo/MessageFeed";
import { shortStage } from "@/components/ceo/stages";
import { clip, monthStart, shiftYears } from "@/components/ceo/params";
import { AlertsPreview } from "@/components/extras";
import { ExportButton } from "@/components/extras/ExportButton";
import { RefreshDataButton } from "@/components/ceo/RefreshDataButton";
import { getRevenueBetween } from "./_lib/queries";

export const metadata = { title: "Overview" };

export default async function CeoOverview() {
  const user = await requireUser(["ceo"]);
  const asOf = await getDataAsOf();
  const lastSync = await getLastSync(user);
  const year = Number(asOf.slice(0, 4));
  const mStart = monthStart(asOf);
  const ytdStart = `${year}-01-01`;
  const curMonth = asOf.slice(0, 7);
  const lyAsOf = shiftYears(asOf, -1);

  const [
    pnl,
    revMtd,
    revMtdLy,
    revYtd,
    revYtdLy,
    pnlYtd,
    pnlLy,
    cashMtd,
    cashMtdLy,
    cashByMonth,
    ar,
    dso,
    crm,
    win,
    winLy,
    stages,
    topCustomers,
    channels,
  ] = await Promise.all([
    getPnlByMonth(user),
    getRevenueBetween(user, mStart, asOf),
    getRevenueBetween(user, shiftYears(mStart, -1), lyAsOf),
    getRevenueBetween(user, ytdStart, asOf),
    getRevenueBetween(user, `${year - 1}-01-01`, lyAsOf),
    getPnlTotals(user, { fromMonth: `${year}-01`, toMonth: curMonth }),
    getPnlTotals(user, { fromMonth: `${year - 1}-01`, toMonth: `${year - 1}-12` }),
    getCollectionsByMonth(user, { from: mStart, to: asOf }),
    getCollectionsByMonth(user, { from: shiftYears(mStart, -1), to: lyAsOf }),
    getCollectionsByMonth(user, {}),
    getReceivablesSummary(user),
    getDso(user),
    getCrmSummary(user),
    getWinRate(user, { from: ytdStart, to: asOf }),
    getWinRate(user, { from: `${year - 1}-01-01`, to: lyAsOf }),
    getPipelineByStage(user),
    getTopCustomersByInvoiced(user, { from: ytdStart, to: asOf, limit: 8 }),
    getLatestMessages(user, { perChannel: 4 }),
  ]);

  // Comparisons are only shown when the prior period is fully covered by the data.
  const firstPnlMonth = pnl[0]?.month ?? curMonth;
  const lyYtdCovered = firstPnlMonth <= `${year - 1}-01`;
  const lyMonthCovered = firstPnlMonth <= shiftYears(mStart, -1).slice(0, 7);
  const sumCollected = (rows: { collected: number }[]) => Math.round(rows.reduce((s, r) => s + r.collected, 0) * 100) / 100;
  const cashNow = sumCollected(cashMtd);
  const cashLy = sumCollected(cashMtdLy);
  const fullMonths = pnl.filter((m) => !m.monthToDate).slice(-12);
  const cashFull = cashByMonth.filter((m) => m.month < curMonth).slice(-12);
  const openStages = stages.filter((s) => s.isOpen);
  const lyLabel = `vs 1–${Number(asOf.slice(8, 10))} ${formatMonth(shiftYears(mStart, -1).slice(0, 7))}`;
  const leadership = channels.find((c) => c.name.toLowerCase() === "leadership");

  return (
    <Stack>
      <PageHeader
        eyebrow={`Overview · ${formatDate(asOf)}`}
        title="The business at a glance"
        description={`Month to date is 1–${Number(asOf.slice(8, 10))} ${formatMonth(curMonth)}; year to date starts 1 Jan ${year}. Every figure is computed from the synced records.`}
        actions={
          <div className="flex flex-wrap items-start gap-2">
            <RefreshDataButton empty={!lastSync} />
            <ExportButton dataset="summary" label="Executive summary" />
            <ButtonLink href="/ceo/chat" variant="primary" size="sm" trailingIcon={<ArrowRight className="size-4" />}>
              Ask Tamra
            </ButtonLink>
          </div>
        }
      />

      <section aria-labelledby="kpi-heading">
        <h2 id="kpi-heading" className="sr-only">
          Key figures
        </h2>
        <KpiGrid>
          <StatTile
            label="Revenue, month to date"
            value={revMtd.revenue}
            format="aed"
            icon={<TrendingUp />}
            delta={{ value: lyMonthCovered ? computeDelta(revMtd.revenue, revMtdLy.revenue) : null, label: lyLabel }}
            sparkline={<Sparkline data={fullMonths.map((m) => m.revenue)} ariaLabel="Revenue, last 12 full months" />}
            href="/ceo/finance"
          />
          <StatTile
            label="Revenue, year to date"
            value={revYtd.revenue}
            format="aed"
            icon={<Landmark />}
            delta={{
              value: lyYtdCovered ? computeDelta(revYtd.revenue, revYtdLy.revenue) : null,
              label: lyYtdCovered ? `vs ${year - 1} same period` : `P&L history starts ${formatMonth(firstPnlMonth)}`,
            }}
            hint={lyYtdCovered ? undefined : `${formatNumber(revYtd.invoices)} invoices`}
            href="/ceo/finance"
          />
          <StatTile
            label="Gross profit, year to date"
            value={pnlYtd.grossProfit}
            format="aed"
            icon={<Percent />}
            hint={`margin ${formatPercent(pnlYtd.grossMarginPct)}`}
            delta={{
              value: pnlYtd.grossMarginPct !== null && pnlLy.grossMarginPct !== null ? pnlYtd.grossMarginPct - pnlLy.grossMarginPct : null,
              label: `margin vs ${year - 1}`,
              kind: "points",
            }}
            href="/ceo/finance"
          />
          <StatTile
            label="Cash collected, month to date"
            value={cashNow}
            format="aed"
            icon={<Banknote />}
            delta={{ value: lyMonthCovered ? computeDelta(cashNow, cashLy) : null, label: lyLabel }}
            sparkline={<Sparkline data={cashFull.map((m) => m.collected)} ariaLabel="Cash collected, last 12 full months" />}
            href="/ceo/finance#collections"
          />
          <StatTile
            label="Receivables outstanding"
            value={ar.outstandingAmount}
            format="aed"
            icon={<Receipt />}
            hint={`${formatNumber(ar.outstandingCount)} invoices · DSO ${dso.dso ?? "–"} days`}
            href="/ceo/finance#aging"
          />
          <StatTile
            label="Receivables overdue"
            value={ar.overdueAmount}
            format="aed"
            icon={<Clock />}
            hint={`${formatNumber(ar.overdueCount)} invoices · ${formatPercent(ar.outstandingAmount ? ar.overdueAmount / ar.outstandingAmount : null)} of AR`}
            href="/ceo/finance#overdue"
          />
          <StatTile
            label="Open pipeline"
            value={crm.openAmount}
            format="aed"
            icon={<Kanban />}
            hint={`${formatNumber(crm.openDeals)} open deals`}
            href="/ceo/sales"
          />
          <StatTile
            label="Win rate, year to date"
            value={win.winRate}
            format="percent"
            icon={<CircleDollarSign />}
            hint={`${formatNumber(win.won)} won · ${formatNumber(win.lost)} lost`}
            delta={{
              value: win.winRate !== null && winLy.winRate !== null ? win.winRate - winLy.winRate : null,
              label: `vs ${year - 1} same period`,
              kind: "points",
            }}
            href="/ceo/sales"
          />
        </KpiGrid>
      </section>

      <ChartGrid layout="2-1">
        <ChartCard
          title="Revenue and profit"
          subtitle={`Monthly P&L, AED. ${formatMonth(curMonth)} is month to date.`}
          table={{
            columns: [
              { key: "month", header: "Month", format: "month" },
              { key: "revenue", header: "Revenue", format: "aed" },
              { key: "grossProfit", header: "Gross profit", format: "aed" },
              { key: "netProfit", header: "Net profit", format: "aed" },
            ],
            rows: pnl.map((m) => ({ id: m.month, month: m.month, revenue: m.revenue, grossProfit: m.grossProfit, netProfit: m.netProfit })),
          }}
        >
          <LineChart
            ariaLabel="Revenue, gross profit and net profit by month"
            data={pnl.map((m) => ({ month: m.month, revenue: m.revenue, grossProfit: m.grossProfit, netProfit: m.netProfit }))}
            xKey="month"
            valueFormat="aed"
            height={300}
            series={[
              { key: "revenue", label: "Revenue", slot: 1 },
              { key: "grossProfit", label: "Gross profit", slot: 3 },
              { key: "netProfit", label: "Net profit", slot: 2 },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="Open pipeline"
          subtitle={`${formatNumber(crm.openDeals)} deals · ${formatAED(crm.openAmount)}`}
          action={
            <Link href="/ceo/sales" className="text-[13px] font-medium text-brand-ink hover:underline">
              Details
            </Link>
          }
        >
          <FunnelChart
            ariaLabel="Open deals by pipeline stage, count and amount"
            stages={openStages.map((s) => ({ name: shortStage(s.stage, s.label), count: s.count, amount: s.amount }))}
            showConversion={false}
            measure="amount"
          />
          <p className="mt-4 text-[12.5px] leading-5 text-ink-3">
            Current snapshot of open deals by stage. Bar length is deal value.
          </p>
        </ChartCard>
      </ChartGrid>

      <ChartGrid layout="2">
        <ChartCard
          title="Top customers, year to date"
          subtitle="Invoiced incl. VAT"
          table={{
            columns: [
              { key: "name", header: "Customer", strong: true },
              { key: "invoices", header: "Invoices", format: "number" },
              { key: "invoiced", header: "Invoiced", format: "aed" },
              { key: "outstanding", header: "Outstanding", format: "aed" },
            ],
            rows: topCustomers.map((c, i) => ({ id: c.contactId ?? `c${i}`, name: c.contactName ?? "Unknown", invoices: c.invoices, invoiced: c.invoiced, outstanding: c.outstanding })),
          }}
        >
          <BarChart
            ariaLabel="Top customers by amount invoiced this year"
            data={topCustomers.map((c) => ({ name: clip(c.contactName ?? "Unknown"), invoiced: c.invoiced }))}
            categoryKey="name"
            orientation="bars"
            valueFormat="aedCompact"
            categoryWidth={170}
            series={[{ key: "invoiced", label: "Invoiced", slot: 1 }]}
          />
        </ChartCard>

        <AlertsPreview user={user} limit={4} />
      </ChartGrid>

      <section>
        <SectionHeader
          title="Leadership channel"
          description="Latest messages from the Leadership Teams channel"
          actions={
            <ButtonLink href={leadership ? `/ceo/teams?channel=${leadership.channelId}` : "/ceo/teams"} size="sm" variant="ghost" trailingIcon={<ArrowRight className="size-4" />}>
              Open team chat
            </ButtonLink>
          }
        />
        <Card padded className="py-1 sm:py-1">
          {leadership && leadership.messages.length ? (
            <MessageFeed messages={leadership.messages} dense />
          ) : (
            <EmptyState size="compact" title="No Leadership messages" />
          )}
        </Card>
      </section>
    </Stack>
  );
}
