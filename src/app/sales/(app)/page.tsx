import { ArrowRight, Briefcase, CircleDollarSign, Percent, Trophy, Users } from "lucide-react";
import { BarChart, ChartCard, FunnelChart, MUTED } from "@/components/charts";
import {
  ButtonLink,
  Card,
  CardHeader,
  ChartGrid,
  KpiGrid,
  PageHeader,
  SectionHeader,
  Stack,
  StatTile,
  formatAEDCompact,
  formatDate,
  formatMonth,
  formatNumber,
  formatMonthShort,
} from "@/components/ui";
import { DealList } from "@/components/sales/DealList";
import { Leaderboard } from "@/components/sales/Leaderboard";
import { TargetHero } from "@/components/sales/TargetHero";
import { AlertsPreview } from "@/components/extras";
import { requireUser } from "@/lib/auth";
import type { SessionUser } from "@/lib/contracts";
import {
  getCrmSummary,
  getDataAsOf,
  getPipelineByStage,
  getTargetsSummary,
  getTargetsVsActual,
  listDeals,
  type DealRow,
  type TargetMonthRow,
} from "@/lib/data";
import { daysLeftInMonth, firstName } from "./_lib/params";

export const metadata = { title: "Overview" };

/** Open deals nearest to closing. Open deals carry no close date in the CRM, so rank by stage (latest first), then value. */
async function nearestToClose(user: SessionUser, ownerId: string | undefined, limit: number): Promise<DealRow[]> {
  const [contract, decision] = await Promise.all([
    listDeals(user, { ownerId, stage: "contractsent", sort: "amount", dir: "desc", pageSize: limit }),
    listDeals(user, { ownerId, stage: "decisionmakerboughtin", sort: "amount", dir: "desc", pageSize: limit }),
  ]);
  return [...contract.rows, ...decision.rows].slice(0, limit);
}

function monthlySeries(rows: TargetMonthRow[]) {
  const by = new Map<string, { month: string; target: number; actual: number }>();
  for (const r of rows) {
    const m = by.get(r.month) ?? { month: r.month, target: 0, actual: 0 };
    m.target += r.targetAed;
    m.actual += r.actualAed;
    by.set(r.month, m);
  }
  return [...by.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({ month: m.month, target: Math.round(m.target * 100) / 100, actual: Math.round(m.actual * 100) / 100 }));
}

export default async function SalesOverview() {
  const user = await requireUser(["sales", "ceo"]);
  const asOf = await getDataAsOf();
  const year = Number(asOf.slice(0, 4));
  const yearStart = `${year}-01-01`;
  const mine = user.ownerId ?? undefined;
  const monthLabel = formatMonth(asOf.slice(0, 7));
  const daysLeft = daysLeftInMonth(asOf);

  const [targets, monthlyRows, teamCrm, myCrm, stages, nearTeam, nearMine, recentWins] = await Promise.all([
    getTargetsSummary(user, { year }),
    getTargetsVsActual(user, { year, ownerId: mine }),
    getCrmSummary(user, { from: yearStart, to: asOf }),
    mine ? getCrmSummary(user, { ownerId: mine, from: yearStart, to: asOf }) : Promise.resolve(null),
    getPipelineByStage(user, { ownerId: mine }),
    mine ? Promise.resolve([] as DealRow[]) : nearestToClose(user, undefined, 6),
    mine ? nearestToClose(user, mine, 6) : Promise.resolve([] as DealRow[]),
    listDeals(user, { ownerId: mine, status: "won", sort: "closeDate", dir: "desc", pageSize: 5 }),
  ]);

  const meIdx = mine ? targets.owners.findIndex((o) => o.ownerId === mine) : -1;
  const me = meIdx >= 0 ? targets.owners[meIdx] : null;
  const monthRows = monthlyRows.filter((r) => r.month === targets.asOfMonth);
  const wonThisMonth = monthRows.reduce((s, r) => s + r.wonCount, 0);
  const openStages = stages.filter((s) => s.isOpen);
  const chart = monthlySeries(monthlyRows);
  const crm = myCrm ?? teamCrm;
  const scopeLabel = me ? "My" : "Team";

  const hero = me ?? { ...targets.team, ownerName: "Team" };

  return (
    <Stack>
      <PageHeader
        eyebrow={me ? `My pipeline · ${monthLabel}` : `Sales team · ${monthLabel}`}
        title={me ? `Welcome back, ${firstName(user.name)}` : "Sales team at a glance"}
        description={
          me
            ? "Your open deals, this month's closed-won against target, and where you stand on the team."
            : "Team-wide pipeline, closed-won against target and the leaderboard. Figures are exact totals from the CRM snapshot."
        }
        actions={
          <>
            <ButtonLink href={mine ? `/sales/deals?owner=${mine}&status=open` : "/sales/deals?status=open"} variant="secondary" size="sm">
              {me ? "My open deals" : "Open deals"}
            </ButtonLink>
            <ButtonLink href="/sales/targets" variant="accent" size="sm" trailingIcon={<ArrowRight className="size-4" />}>
              Targets
            </ButtonLink>
          </>
        }
      />

      <ChartGrid layout="2">
        <TargetHero
          eyebrow={`${me ? "My" : "Team"} closed-won · ${monthLabel} to date`}
          actual={hero.currentActual}
          target={hero.currentTarget}
          attainment={hero.currentAttainment}
          wonCount={wonThisMonth}
          daysLeft={daysLeft}
          rank={me ? { position: meIdx + 1, of: targets.owners.length } : null}
          footer={`Month to date through ${formatDate(asOf)}. Actual = closed-won deal amounts with a close date this month.`}
        />
        <Card className="flex flex-col">
          <CardHeader
            title={`${scopeLabel} open pipeline`}
            subtitle={`${formatNumber(crm.openDeals)} open deals by stage`}
            icon={<Briefcase aria-hidden />}
          />
          <div className="flex-1 px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
            <FunnelChart
              ariaLabel={`${scopeLabel} open deals by stage`}
              showConversion={false}
              stages={openStages.map((s) => ({ name: s.label, count: s.count, amount: s.amount }))}
            />
          </div>
        </Card>
      </ChartGrid>

      <KpiGrid>
        <StatTile
          label={`${scopeLabel} open pipeline`}
          value={crm.openAmount}
          format="aedCompact"
          icon={<CircleDollarSign aria-hidden />}
          hint={`${formatNumber(crm.openDeals)} open deals`}
          href={mine ? `/sales/pipeline?owner=${mine}` : "/sales/pipeline"}
        />
        <StatTile
          label={`${scopeLabel} won ${year} YTD`}
          value={(me ?? targets.team).actualYtd}
          format="aedCompact"
          icon={<Trophy aria-hidden />}
          hint={`${formatNumber(crm.wonDeals)} deals won`}
          href={mine ? `/sales/deals?owner=${mine}&status=won&range=ytd` : "/sales/deals?status=won&range=ytd"}
        />
        <StatTile
          label="YTD attainment"
          value={(me ?? targets.team).attainmentYtd}
          format="percent"
          icon={<Users aria-hidden />}
          hint={`of ${formatAEDCompact((me ?? targets.team).targetYtd)} target`}
          href="/sales/targets"
        />
        <StatTile
          label={`${scopeLabel} win rate ${year}`}
          value={crm.winRate}
          format="percent"
          icon={<Percent aria-hidden />}
          hint={`${formatNumber(crm.wonDeals)} won / ${formatNumber((crm.wonDeals + crm.lostDeals))} closed`}
        />
      </KpiGrid>

      <ChartGrid layout="2">
        <Card className="flex flex-col">
          <CardHeader
            title={me ? "My deals nearest to close" : "Deals nearest to close"}
            subtitle="Contract sent first, then decision maker bought in; largest first. Open deals have no close date in the CRM."
            action={
              <ButtonLink href={mine ? `/sales/pipeline?owner=${mine}` : "/sales/pipeline"} size="sm" variant="ghost">
                Pipeline
              </ButtonLink>
            }
          />
          <div className="mt-3 flex-1 pb-2">
            <DealList deals={me ? nearMine : nearTeam} showOwner={!me} emptyTitle="No late-stage open deals" />
          </div>
        </Card>
        <ChartCard
          title={`${me ? "My" : "Team"} ${year}: won vs target`}
          subtitle={`Closed-won by month against the sales-targets sheet, AED. ${formatMonthShort(targets.asOfMonth)} is month to date.`}
          table={{
            columns: [
              { key: "month", header: "Month", format: "month" },
              { key: "target", header: "Target", format: "aed" },
              { key: "actual", header: "Won", format: "aed" },
            ],
            rows: chart.map((m) => ({ id: m.month, ...m })),
            totals: { target: chart.reduce((s, m) => s + m.target, 0), actual: chart.reduce((s, m) => s + m.actual, 0) },
          }}
        >
          <BarChart
            ariaLabel={`${me ? "My" : "Team"} closed-won against target by month, ${year}`}
            data={chart}
            categoryKey="month"
            categoryFormat="monthShort"
            valueFormat="aedCompact"
            series={[
              { key: "target", label: "Target", color: MUTED },
              { key: "actual", label: "Won", slot: 1 },
            ]}
            height={260}
          />
        </ChartCard>
      </ChartGrid>

      <section>
        <SectionHeader
          title={me ? "Team leaderboard" : "Leaderboard"}
          description={`Ranked by ${year} year-to-date attainment. ${monthLabel} is month to date.`}
          actions={
            <ButtonLink href="/sales/targets" size="sm" variant="ghost" trailingIcon={<ArrowRight className="size-4" />}>
              Full targets
            </ButtonLink>
          }
        />
        <Card className="overflow-hidden">
          <Leaderboard rows={targets.owners} team={targets.team} highlight={mine} monthLabel={formatMonthShort(targets.asOfMonth)} year={year} compact />
        </Card>
      </section>

      <ChartGrid layout="2">
        <Card>
        <CardHeader
          title={me ? "My latest wins" : "Latest wins"}
          subtitle="Most recent closed-won deals"
          icon={<Trophy aria-hidden />}
          action={
            <ButtonLink href={mine ? `/sales/deals?owner=${mine}&status=won` : "/sales/deals?status=won"} size="sm" variant="ghost">
              All wins
            </ButtonLink>
          }
        />
        <div className="mt-3 pb-2">
          <DealList deals={recentWins.rows} showOwner={!me} dateKind="closed" emptyTitle="No closed-won deals yet" />
        </div>
        </Card>
        <AlertsPreview user={user} ownerId={mine} viewAllHref={null} limit={4} title={me ? "My alerts" : "Needs attention"} />
      </ChartGrid>
    </Stack>
  );
}
