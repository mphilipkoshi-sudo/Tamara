import { CircleDollarSign, Percent, Trophy, XCircle } from "lucide-react";
import { BarChart, ChartCard, FunnelChart } from "@/components/charts";
import {
  ChartGrid,
  DateRangePicker,
  FilterBar,
  KpiGrid,
  PageHeader,
  SectionHeader,
  Stack,
  StatTile,
  UrlSelect,
  dateRangeFromSearchParams,
  formatAEDCompact,
  formatDateRange,
  formatNumber,
} from "@/components/ui";
import { PipelineBoard } from "@/components/sales/PipelineBoard";
import { requireUser } from "@/lib/auth";
import { getCrmSummary, getDataAsOf, getLostReasons, getPipelineByStage, getWonLostByMonth, listDeals, listOwners } from "@/lib/data";
import { param, type SearchParams } from "../_lib/params";

export const metadata = { title: "Pipeline" };

const PER_COLUMN = 6;

export default async function PipelinePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser(["sales", "ceo"]);
  const sp = await searchParams;
  const asOf = await getDataAsOf();
  const range = dateRangeFromSearchParams(sp, asOf, "ytd");
  const owners = await listOwners(user);
  const requested = param(sp, "owner");
  const ownerId = requested && owners.some((o) => o.id === requested) ? requested : undefined;
  const period = { ownerId, from: range.from ?? undefined, to: range.to };

  const [stages, summary, lost, monthly] = await Promise.all([
    getPipelineByStage(user, period),
    getCrmSummary(user, period),
    getLostReasons(user, period),
    getWonLostByMonth(user, period),
  ]);
  const openStages = stages.filter((s) => s.isOpen);
  const boards = await Promise.all(
    openStages.map((s) => listDeals(user, { ownerId, stage: s.stage, sort: "amount", dir: "desc", pageSize: PER_COLUMN })),
  );
  const ownerName = ownerId ? owners.find((o) => o.id === ownerId)?.name : null;
  const periodLabel = range.from ? formatDateRange(range.from, range.to) : "All time";
  const stageQs = (stage: string) => {
    const q = new URLSearchParams({ stage });
    if (ownerId) q.set("owner", ownerId);
    return `/sales/deals?${q.toString()}`;
  };

  return (
    <Stack>
      <PageHeader
        eyebrow="Pipeline"
        title={ownerName ? `${ownerName}'s pipeline` : "Team pipeline"}
        description="Open stages are the live CRM snapshot. Won, lost and win rate use deals closed in the selected period."
        actions={
          <FilterBar>
            <UrlSelect
              param="owner"
              label="Account manager"
              placeholder="All account managers"
              options={owners.map((o) => ({ value: o.id, label: o.id === user.ownerId ? `${o.name} (me)` : o.name }))}
              size="sm"
            />
            <DateRangePicker asOf={asOf} defaultPreset="ytd" />
          </FilterBar>
        }
      />

      <KpiGrid>
        <StatTile label="Open pipeline" value={summary.openAmount} format="aedCompact" icon={<CircleDollarSign aria-hidden />} hint={`${formatNumber(summary.openDeals)} open deals · now`} />
        <StatTile label="Closed won" value={summary.wonAmount} format="aedCompact" icon={<Trophy aria-hidden />} hint={`${formatNumber(summary.wonDeals)} deals · ${periodLabel}`} href={stageQs("closedwon")} />
        <StatTile label="Closed lost" value={summary.lostAmount} format="aedCompact" icon={<XCircle aria-hidden />} hint={`${formatNumber(summary.lostDeals)} deals · ${periodLabel}`} href={stageQs("closedlost")} />
        <StatTile
          label="Win rate"
          value={summary.winRate}
          format="percent"
          icon={<Percent aria-hidden />}
          hint={summary.avgWonDealAmount !== null ? `Avg won deal ${formatAEDCompact(summary.avgWonDealAmount)}` : periodLabel}
        />
      </KpiGrid>

      <section>
        <SectionHeader
          title="Stage board"
          description={`Largest ${PER_COLUMN} open deals per stage. Total open ${formatAEDCompact(summary.openAmount)} across ${formatNumber(summary.openDeals)} deals.`}
        />
        <PipelineBoard
          perColumn={PER_COLUMN}
          stageHref={stageQs}
          columns={openStages.map((s, i) => ({
            stage: s.stage,
            label: s.label,
            count: s.count,
            amount: s.amount,
            deals: boards[i].rows.map((d) => ({ id: d.id, dealName: d.dealName, companyName: d.companyName, ownerName: d.ownerName, amount: d.amount, createdAt: d.createdAt })),
          }))}
        />
      </section>

      <ChartGrid layout="2">
        <ChartCard
          title="Pipeline by stage"
          subtitle="Open deals, count and value"
          table={{
            columns: [
              { key: "label", header: "Stage", strong: true },
              { key: "count", header: "Deals", format: "number" },
              { key: "amount", header: "Value", format: "aed" },
            ],
            rows: openStages.map((s) => ({ id: s.stage, label: s.label, count: s.count, amount: s.amount })),
            totals: { count: summary.openDeals, amount: summary.openAmount },
          }}
        >
          <FunnelChart ariaLabel="Open deals by stage" showConversion={false} measure="amount" stages={openStages.map((s) => ({ name: s.label, count: s.count, amount: s.amount }))} />
        </ChartCard>
        <ChartCard
          title="Why deals are lost"
          subtitle={`Closed-lost deals by reason · ${periodLabel}`}
          table={{
            columns: [
              { key: "reason", header: "Reason", strong: true },
              { key: "count", header: "Deals", format: "number" },
              { key: "share", header: "Share", format: "percent" },
              { key: "amount", header: "Value", format: "aed" },
            ],
            rows: lost.map((r) => ({ id: r.reason, ...r })),
            totals: { count: summary.lostDeals, amount: summary.lostAmount },
          }}
        >
          {lost.length ? (
            <BarChart ariaLabel="Lost deals by reason" data={lost.map((r) => ({ reason: r.reason, count: r.count }))} categoryKey="reason" orientation="bars" valueFormat="number" series={[{ key: "count", label: "Lost deals", slot: 4 }]} categoryWidth={150} />
          ) : (
            <p className="py-10 text-center text-[13px] text-ink-3">No lost deals in this period.</p>
          )}
        </ChartCard>
      </ChartGrid>

      <ChartCard
        title="Won and lost by month"
        subtitle={`Deal count by close month · ${periodLabel}`}
        table={{
          columns: [
            { key: "month", header: "Month", format: "month" },
            { key: "wonCount", header: "Won", format: "number" },
            { key: "wonAmount", header: "Won value", format: "aed" },
            { key: "lostCount", header: "Lost", format: "number" },
            { key: "winRate", header: "Win rate", format: "percent" },
          ],
          rows: monthly.map((m) => ({ id: m.month, ...m })),
          totals: { wonCount: summary.wonDeals, wonAmount: summary.wonAmount, lostCount: summary.lostDeals },
        }}
      >
        {monthly.length ? (
          <BarChart
            ariaLabel="Won and lost deals by close month"
            data={monthly.map((m) => ({ ...m }))}
            categoryKey="month"
            categoryFormat="monthShort"
            valueFormat="number"
            series={[
              { key: "wonCount", label: "Won", slot: 1 },
              { key: "lostCount", label: "Lost", slot: 4 },
            ]}
            height={260}
          />
        ) : (
          <p className="py-10 text-center text-[13px] text-ink-3">No closed deals in this period.</p>
        )}
      </ChartCard>
    </Stack>
  );
}
