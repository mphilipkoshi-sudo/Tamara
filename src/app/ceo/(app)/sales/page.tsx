import { Award, Kanban, Percent, Trophy } from "lucide-react";
import { requireUser } from "@/lib/auth";
import {
  DEAL_STAGES,
  getCrmSummary,
  getDataAsOf,
  getDealsByOwner,
  getLostReasons,
  getPipelineByStage,
  getTargetsSummary,
  getWonLostByMonth,
  listDeals,
  listOwners,
  type DealStage,
} from "@/lib/data";
import { BarChart, ChartCard, DonutChart, FunnelChart } from "@/components/charts";
import {
  Badge,
  Card,
  CardHeader,
  ChartGrid,
  DateRangePicker,
  FilterBar,
  KpiGrid,
  Meter,
  PageHeader,
  Stack,
  StatTile,
  Table,
  UrlSelect,
  dateRangeFromSearchParams,
  formatAED,
  formatAEDCompact,
  formatDateRange,
  formatMonth,
  formatNumber,
  formatPercent,
  previousPeriod,
  computeDelta,
  type BadgeTone,
} from "@/components/ui";
import { Pager } from "@/components/ceo/Pager";
import { SearchForm } from "@/components/ceo/SearchForm";
import { shortStage } from "@/components/ceo/stages";
import { oneOf, pageParam, param, type SearchParams } from "@/components/ceo/params";
import { ExportButton } from "@/components/extras/ExportButton";

export const metadata = { title: "Sales" };

const STATUS = ["open", "won", "lost", "closed"] as const;
const SORTS = ["closeDate", "amount", "createdAt"] as const;

const stageTone = (s: DealStage): BadgeTone => (s === "closedwon" ? "success" : s === "closedlost" ? "danger" : "info");

export default async function CeoSalesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser(["ceo"]);
  const sp = await searchParams;
  const asOf = await getDataAsOf();
  const range = dateRangeFromSearchParams(sp, asOf, "ytd");
  const prev = previousPeriod(range);
  const owners = await listOwners(user);
  const ownerId = oneOf(param(sp, "owner"), owners.map((o) => o.id));
  const f = { ownerId, from: range.from ?? undefined, to: range.to };

  const status = oneOf(param(sp, "status"), STATUS);
  const stage = oneOf(param(sp, "stage"), DEAL_STAGES.map((s) => s.stage));
  const sort = oneOf(param(sp, "sort"), SORTS) ?? "closeDate";
  const q = param(sp, "q");
  const page = pageParam(sp);
  // Won/lost filters respect the date range (close date); open deals have no close date.
  const dealsUseRange = status === "won" || status === "lost" || status === "closed";

  const dealFilters = (p: number) => ({
    ownerId,
    status,
    stage,
    search: q,
    sort,
    dir: "desc" as const,
    page: p,
    pageSize: 25,
    ...(dealsUseRange ? { from: range.from ?? undefined, to: range.to } : {}),
  });

  const [summary, prevSummary, stages, wonLost, byOwner, lost, targets, firstDeals] = await Promise.all([
    getCrmSummary(user, f),
    prev ? getCrmSummary(user, { ownerId, ...prev }) : Promise.resolve(null),
    getPipelineByStage(user, { ownerId }),
    getWonLostByMonth(user, f),
    getDealsByOwner(user, f),
    getLostReasons(user, f),
    getTargetsSummary(user, { year: Number(asOf.slice(0, 4)), ownerId }),
    listDeals(user, dealFilters(page)),
  ]);
  // A stale ?page= beyond the last page (e.g. after narrowing a filter) shows the last page instead.
  const deals = firstDeals.pageCount > 0 && firstDeals.page > firstDeals.pageCount ? await listDeals(user, dealFilters(firstDeals.pageCount)) : firstDeals;

  const periodLabel = range.from ? formatDateRange(range.from, range.to) : `All time to ${formatDateRange(range.to, range.to)}`;
  const prevLabel = prev ? "vs previous period" : "no prior period";
  const ownerName = ownerId ? owners.find((o) => o.id === ownerId)?.name : null;
  const openStages = stages.filter((s) => s.isOpen);

  return (
    <Stack>
      <PageHeader
        eyebrow="Sales · CRM"
        title={ownerName ? `${ownerName}'s pipeline` : "Pipeline and wins"}
        description={`Won and lost figures use the deal close date (${periodLabel}). Open pipeline is the current snapshot.`}
        actions={
          <FilterBar>
            <DateRangePicker asOf={asOf} defaultPreset="ytd" />
            <UrlSelect
              param="owner"
              label="Account manager"
              placeholder="All account managers"
              options={owners.map((o) => ({ value: o.id, label: o.name }))}
            />
            <ExportButton dataset="deals" label="Export deals" params={{ from: range.from, to: range.to, owner: ownerId }} />
          </FilterBar>
        }
      />

      <KpiGrid>
        <StatTile
          label="Won revenue"
          value={summary.wonAmount}
          format="aed"
          icon={<Trophy />}
          hint={`${formatNumber(summary.wonDeals)} deals`}
          delta={{ value: prevSummary ? computeDelta(summary.wonAmount, prevSummary.wonAmount) : null, label: prevLabel }}
        />
        <StatTile
          label="Win rate"
          value={summary.winRate}
          format="percent"
          icon={<Percent />}
          hint={`by value ${formatPercent(summary.winRateByAmount)}`}
          delta={{
            value: prevSummary && summary.winRate !== null && prevSummary.winRate !== null ? summary.winRate - prevSummary.winRate : null,
            label: prevLabel,
            kind: "points",
          }}
        />
        <StatTile
          label="Average won deal"
          value={summary.avgWonDealAmount}
          format="aed"
          icon={<Award />}
          hint={`${formatNumber(summary.lostDeals)} lost · ${formatAED(summary.lostAmount)}`}
        />
        <StatTile label="Open pipeline" value={summary.openAmount} format="aed" icon={<Kanban />} hint={`${formatNumber(summary.openDeals)} open deals`} />
      </KpiGrid>

      <ChartGrid layout="2-1">
        <ChartCard
          title="Won and lost by month"
          subtitle="Deal value by close month, AED"
          table={{
            columns: [
              { key: "month", header: "Month", format: "month" },
              { key: "wonCount", header: "Won", format: "number" },
              { key: "wonAmount", header: "Won value", format: "aed" },
              { key: "lostCount", header: "Lost", format: "number" },
              { key: "lostAmount", header: "Lost value", format: "aed" },
              { key: "winRate", header: "Win rate", format: "percent" },
            ],
            rows: wonLost.map((m) => ({ id: m.month, ...m })),
            totals: {
              wonCount: summary.wonDeals,
              wonAmount: summary.wonAmount,
              lostCount: summary.lostDeals,
              lostAmount: summary.lostAmount,
              winRate: summary.winRate,
            },
          }}
        >
          <BarChart
            ariaLabel="Won and lost deal value by close month"
            data={wonLost.map((m) => ({ month: m.month, wonAmount: m.wonAmount, lostAmount: m.lostAmount }))}
            categoryKey="month"
            categoryFormat="monthShort"
            valueFormat="aed"
            series={[
              { key: "wonAmount", label: "Won", slot: 1 },
              { key: "lostAmount", label: "Lost", slot: 4 },
            ]}
          />
        </ChartCard>
        <ChartCard title="Open pipeline by stage" subtitle={`${formatNumber(summary.openDeals)} deals · ${formatAED(summary.openAmount)}`}>
          <FunnelChart
            ariaLabel="Open deals by stage"
            stages={openStages.map((s) => ({ name: shortStage(s.stage, s.label), count: s.count, amount: s.amount }))}
            showConversion={false}
          />
          <p className="mt-4 text-[12.5px] leading-5 text-ink-3">Bar length is the number of deals in each stage.</p>
        </ChartCard>
      </ChartGrid>

      <ChartGrid layout="2">
        <ChartCard
          title="Won revenue by account manager"
          subtitle={periodLabel}
          table={{
            columns: [
              { key: "ownerName", header: "Owner", strong: true },
              { key: "wonCount", header: "Won", format: "number" },
              { key: "wonAmount", header: "Won value", format: "aed" },
              { key: "winRate", header: "Win rate", format: "percent" },
              { key: "openAmount", header: "Open pipeline", format: "aed" },
            ],
            rows: byOwner.map((o) => ({ id: o.ownerId, ...o })),
          }}
        >
          <BarChart
            ariaLabel="Closed-won value by account manager"
            data={byOwner.map((o) => ({ owner: o.ownerName, wonAmount: o.wonAmount }))}
            categoryKey="owner"
            orientation="bars"
            valueFormat="aedCompact"
            categoryWidth={130}
            series={[{ key: "wonAmount", label: "Won value", slot: 1 }]}
          />
        </ChartCard>
        <ChartCard
          title="Why deals are lost"
          subtitle={`${formatNumber(summary.lostDeals)} lost deals · ${periodLabel}`}
          table={{
            columns: [
              { key: "reason", header: "Reason", strong: true },
              { key: "count", header: "Deals", format: "number" },
              { key: "amount", header: "Value", format: "aed" },
              { key: "share", header: "Share", format: "percent" },
            ],
            rows: lost.map((r) => ({ id: r.reason, ...r })),
          }}
        >
          <DonutChart
            ariaLabel="Lost deals by reason"
            data={lost.map((r, i) => ({ name: r.reason, value: r.count, slot: r.reason === "Not recorded" ? undefined : i + 1 }))}
            valueFormat="number"
            centerLabel="Lost deals"
            centerValue={formatNumber(summary.lostDeals)}
            legendPosition="side"
            size={180}
          />
        </ChartCard>
      </ChartGrid>

      <Card>
        <CardHeader
          title={`Sales vs targets, ${targets.year}`}
          subtitle={`Year to date through ${formatMonth(targets.asOfMonth)} (month to date). Actual = closed-won deal value by close month.`}
        />
        <div className="grid gap-x-10 gap-y-5 px-5 pb-6 pt-5 sm:px-6 md:grid-cols-2">
          {!ownerId ? (
            <div className="md:col-span-2">
              <Meter
                value={targets.team.targetYtd ? targets.team.actualYtd / targets.team.targetYtd : null}
                label="Whole team, year to date"
                valueLabel={`${formatAED(targets.team.actualYtd)} of ${formatAED(targets.team.targetYtd)} · ${formatPercent(
                  targets.team.targetYtd ? targets.team.actualYtd / targets.team.targetYtd : null,
                )}`}
              />
            </div>
          ) : null}
          {targets.owners.map((o) => (
            <Meter
              key={o.ownerId}
              size="sm"
              value={o.attainmentYtd}
              label={o.ownerName}
              valueLabel={`${formatAEDCompact(o.actualYtd)} / ${formatAEDCompact(o.targetYtd)} · ${formatPercent(o.attainmentYtd)}`}
            />
          ))}
        </div>
      </Card>

      <Card id="deals">
        <CardHeader
          title="Deals"
          subtitle={
            dealsUseRange
              ? `${formatNumber(deals.total)} deals closed ${periodLabel}`
              : `${formatNumber(deals.total)} deals${status === "open" ? " currently open" : ", any date"}`
          }
        />
        <div className="flex flex-wrap items-center gap-2 px-5 pt-4 sm:px-6">
          <SearchForm params={sp} placeholder="Deal or company" label="Search deals" keep={["range", "from", "to", "owner", "status", "stage", "sort"]} />
          <UrlSelect
            param="status"
            label="Deal status"
            placeholder="All deals"
            size="sm"
            options={[
              { value: "open", label: "Open" },
              { value: "won", label: "Won in period" },
              { value: "lost", label: "Lost in period" },
              { value: "closed", label: "Closed in period" },
            ]}
          />
          <UrlSelect param="stage" label="Stage" placeholder="Any stage" size="sm" options={DEAL_STAGES.map((s) => ({ value: s.stage, label: s.label }))} />
          <UrlSelect
            param="sort"
            label="Sort"
            placeholder="Latest close date"
            size="sm"
            options={[
              { value: "amount", label: "Largest amount" },
              { value: "createdAt", label: "Newest created" },
            ]}
          />
        </div>
        <div className="mt-4 border-t border-line">
          <Table
            caption="Deals"
            columns={[
              { key: "dealName", header: "Deal", strong: true },
              { key: "companyName", header: "Company", hideBelow: "md" },
              { key: "ownerName", header: "Owner", hideBelow: "lg" },
              { key: "stage", header: "Stage" },
              { key: "closeDate", header: "Closed", format: "date", hideBelow: "sm" },
              { key: "amount", header: "Amount", format: "aed" },
            ]}
            rows={deals.rows.map((d) => ({
              id: d.id,
              dealName: d.dealName,
              companyName: d.companyName,
              ownerName: d.ownerName,
              stage: d.stageLabel,
              closeDate: d.closeDate,
              amount: d.amount,
              display: {
                stage: (
                  <span title={d.lostReason ?? undefined}>
                    <Badge tone={stageTone(d.stage)} dot>
                      {d.stageLabel}
                    </Badge>
                  </span>
                ),
              },
            }))}
            empty={{ title: "No deals match", description: "Try another status, stage or search." }}
          />
        </div>
        <div className="border-t border-line px-5 py-3 sm:px-6">
          <Pager path="/ceo/sales" params={sp} page={deals.page} pageCount={deals.pageCount} total={deals.total} pageSize={deals.pageSize} noun="deals" />
        </div>
      </Card>
    </Stack>
  );
}
