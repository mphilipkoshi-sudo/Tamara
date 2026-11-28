import { Eye } from "lucide-react";
import { AreaChart, ChartCard, DonutChart, Sparkline } from "@/components/charts";
import { AppShell } from "@/components/shell/AppShell";
import { ButtonLink, ChartGrid, DataAsOf, DateRangePicker, FilterBar, KpiGrid, PageHeader, Stack, StatTile, Table } from "@/components/ui";
import { SAMPLE_AS_OF, categories, deals, monthly, sampleNav, sampleSalesNav } from "../sample";

export const metadata = { title: "Shell preview" };

export default async function ShellPreview({ searchParams }: { searchParams: Promise<{ portal?: string }> }) {
  const { portal: p } = await searchParams;
  const portal = p === "sales" ? "sales" : "ceo";
  const rev = monthly.map((m) => m.revenue);
  return (
    <AppShell
      portal={portal}
      nav={portal === "ceo" ? sampleNav : sampleSalesNav}
      user={portal === "ceo" ? { name: "Khalid Al Rashid", role: "Chief Executive" } : { name: "Layla Haddad", role: "Account manager" }}
      dataAsOf={<DataAsOf asOf={SAMPLE_AS_OF} syncedAt="2026-11-26T06:00:00Z" />}
      topBarActions={
        portal === "ceo" ? (
          <span className="hidden md:block">
            <ButtonLink href="/design/shell?portal=sales" size="sm" variant="ghost" leadingIcon={<Eye className="size-4" />}>
              Sales view
            </ButtonLink>
          </span>
        ) : null
      }
    >
      <Stack>
        <PageHeader
          eyebrow="Sample data"
          title={portal === "ceo" ? "Good morning, Khalid" : "Your pipeline"}
          description="Shell preview with the standard page pattern: header, filter row, KPI row, chart grid, table."
          actions={
            <FilterBar>
              <DateRangePicker asOf={SAMPLE_AS_OF} defaultPreset="ytd" />
            </FilterBar>
          }
        />
        <KpiGrid>
          <StatTile label="Revenue" value={1612000} format="aedCompact" delta={{ value: 0.037, label: "vs Oct" }} sparkline={<Sparkline data={rev} ariaLabel="Revenue trend" />} />
          <StatTile label="Gross margin" value={0.305} format="percent" delta={{ value: -0.012, label: "vs Oct", kind: "points" }} />
          <StatTile label="Cash on hand" value={4820500} format="aedCompact" delta={{ value: 0.06, label: "vs Oct" }} />
          <StatTile label="Overdue" value={386400} format="aedCompact" delta={{ value: 0.084, label: "vs Oct", goodWhen: "down" }} />
        </KpiGrid>
        <ChartGrid layout="2-1">
          <ChartCard title="Revenue" subtitle="Monthly, AED">
            <AreaChart ariaLabel="Revenue by month" data={monthly} xKey="month" valueFormat="aed" series={[{ key: "revenue", label: "Revenue" }]} />
          </ChartCard>
          <ChartCard title="By category">
            <DonutChart ariaLabel="Sales by category" data={categories} valueFormat="aed" legendPosition="bottom" size={170} />
          </ChartCard>
        </ChartGrid>
        <section className="rounded-[var(--radius-card)] border border-line bg-surface shadow-card">
          <Table
            caption="Deals"
            columns={[
              { key: "account", header: "Account", strong: true },
              { key: "owner", header: "Owner", hideBelow: "md" },
              { key: "stage", header: "Stage" },
              { key: "amount", header: "Amount", format: "aed" },
            ]}
            rows={deals}
            totals={{ amount: deals.reduce((a, d) => a + d.amount, 0) }}
          />
        </section>
      </Stack>
    </AppShell>
  );
}
