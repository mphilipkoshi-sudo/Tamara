import { CalendarRange, Flag, Target, Trophy } from "lucide-react";
import { BarChart, ChartCard, LineChart, MUTED } from "@/components/charts";
import { Card, CardHeader, ChartGrid, KpiGrid, PageHeader, SectionHeader, Stack, StatTile, formatAEDCompact, formatMonth, formatMonthShort, formatPercent } from "@/components/ui";
import { AttainmentGrid } from "@/components/sales/AttainmentGrid";
import { Leaderboard } from "@/components/sales/Leaderboard";
import { requireUser } from "@/lib/auth";
import { getDataAsOf, getTargetsSummary, getTargetsVsActual } from "@/lib/data";
import { ExportButton } from "@/components/extras/ExportButton";

export const metadata = { title: "Targets" };

const r2 = (n: number) => Math.round(n * 100) / 100;

export default async function TargetsPage() {
  const user = await requireUser(["sales", "ceo"]);
  const asOf = await getDataAsOf();
  const year = Number(asOf.slice(0, 4));
  const [summary, rows] = await Promise.all([getTargetsSummary(user, { year }), getTargetsVsActual(user, { year })]);
  const mine = user.ownerId;
  const me = mine ? summary.owners.find((o) => o.ownerId === mine) : undefined;
  const focus = me ?? summary.team;
  const cur = summary.asOfMonth;
  const monthLabel = formatMonth(cur);

  // Team (or my) monthly target vs actual, and the cumulative YTD curve.
  const scoped = me ? rows.filter((r) => r.ownerId === mine) : rows;
  const byMonth = new Map<string, { month: string; target: number; actual: number }>();
  for (const r of scoped) {
    const m = byMonth.get(r.month) ?? { month: r.month, target: 0, actual: 0 };
    m.target += r.targetAed;
    m.actual += r.actualAed;
    byMonth.set(r.month, m);
  }
  const monthly = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month)).map((m) => ({ ...m, target: r2(m.target), actual: r2(m.actual) }));
  let ct = 0;
  let ca = 0;
  const cumulative = monthly.map((m) => {
    ct += m.target;
    ca += m.actual;
    return { month: m.month, target: r2(ct), actual: m.month <= cur ? r2(ca) : null };
  });

  // Owner x month grid, in leaderboard order.
  const grid = summary.owners.map((o) => ({
    ownerId: o.ownerId,
    ownerName: o.ownerName,
    cells: rows.filter((r) => r.ownerId === o.ownerId && r.month <= cur).map((r) => ({ month: r.month, targetAed: r.targetAed, actualAed: r.actualAed, attainment: r.attainment, monthToDate: r.monthToDate })),
  }));
  const rank = me ? summary.owners.findIndex((o) => o.ownerId === mine) + 1 : 0;
  const scope = me ? "My" : "Team";

  return (
    <Stack>
      <PageHeader
        eyebrow={`Sales vs targets · ${year}`}
        title={me ? "My targets" : "Targets and attainment"}
        description={`Monthly targets from the ${year} sales-targets sheet against closed-won deal amounts, per account manager. ${monthLabel} is month to date.`}
        actions={<ExportButton dataset="targets" label="Export CSV" />}
      />

      <KpiGrid>
        <StatTile
          label={`${scope} ${formatMonthShort(cur)} attainment`}
          value={focus.currentAttainment}
          format="percent"
          icon={<Target aria-hidden />}
          hint={`${formatAEDCompact(focus.currentActual)} of ${formatAEDCompact(focus.currentTarget)}`}
        />
        <StatTile label={`${scope} YTD attainment`} value={focus.attainmentYtd} format="percent" icon={<Trophy aria-hidden />} hint={`${formatAEDCompact(focus.actualYtd)} of ${formatAEDCompact(focus.targetYtd)}`} />
        <StatTile
          label={`${scope} YTD gap`}
          value={focus.actualYtd - focus.targetYtd}
          format="aedCompact"
          icon={<Flag aria-hidden />}
          hint={focus.actualYtd >= focus.targetYtd ? "Ahead of target" : "Behind target"}
        />
        <StatTile
          label={`${scope} ${year} sheet target`}
          value={focus.targetFullYear}
          format="aedCompact"
          icon={<CalendarRange aria-hidden />}
          hint={me ? `Rank ${rank} of ${summary.owners.length} on YTD attainment` : `${formatPercent(focus.targetFullYear ? focus.actualYtd / focus.targetFullYear : null)} of the year already won`}
        />
      </KpiGrid>

      <section>
        <SectionHeader title="Leaderboard" description={`Ranked by ${year} year-to-date attainment. Hover a value for the exact AED amount.`} />
        <Card className="overflow-hidden">
          <Leaderboard rows={summary.owners} team={summary.team} highlight={mine} monthLabel={formatMonthShort(cur)} year={year} />
        </Card>
      </section>

      <ChartGrid layout="2">
        <ChartCard
          title={`${scope} target vs won by month`}
          subtitle="AED, closed-won by close month"
          table={{
            columns: [
              { key: "month", header: "Month", format: "month" },
              { key: "target", header: "Target", format: "aed" },
              { key: "actual", header: "Won", format: "aed" },
              { key: "attainment", header: "Attainment", format: "percent" },
            ],
            rows: monthly.map((m) => ({ id: m.month, ...m, attainment: m.target ? m.actual / m.target : null })),
            totals: { target: r2(monthly.reduce((s, m) => s + m.target, 0)), actual: r2(monthly.reduce((s, m) => s + m.actual, 0)) },
          }}
        >
          <BarChart
            ariaLabel={`${scope} monthly target against closed-won, ${year}`}
            data={monthly}
            categoryKey="month"
            categoryFormat="monthShort"
            valueFormat="aedCompact"
            series={[
              { key: "target", label: "Target", color: MUTED },
              { key: "actual", label: "Won", slot: 1 },
            ]}
            height={280}
          />
        </ChartCard>
        <ChartCard
          title={`${scope} cumulative ${year}`}
          subtitle="Running total of won against running target"
          table={{
            columns: [
              { key: "month", header: "Month", format: "month" },
              { key: "target", header: "Cumulative target", format: "aed" },
              { key: "actual", header: "Cumulative won", format: "aed" },
            ],
            rows: cumulative.map((m) => ({ id: m.month, ...m })),
          }}
        >
          <LineChart
            ariaLabel={`${scope} cumulative closed-won against cumulative target, ${year}`}
            data={cumulative}
            xKey="month"
            valueFormat="aedCompact"
            series={[
              { key: "target", label: "Target", color: MUTED },
              { key: "actual", label: "Won", slot: 1 },
            ]}
            height={280}
          />
        </ChartCard>
      </ChartGrid>

      <Card className="overflow-hidden">
        <CardHeader title="Monthly attainment" subtitle="Closed-won as a share of each month's target. 100% or more is on target; 80–99% is close; below 80% is behind." />
        <div className="px-3 pb-4 pt-3 sm:px-4">
          <AttainmentGrid rows={grid} highlight={mine} />
        </div>
      </Card>
    </Stack>
  );
}
