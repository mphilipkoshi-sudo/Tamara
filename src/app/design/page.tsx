import { ArrowRight, Download, Mail, Search, TrendingUp, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AreaChart, BarChart, ChartCard, DonutChart, FunnelChart, LineChart, Sparkline } from "@/components/charts";
import { Logo } from "@/components/shell/Logo";
import {
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Callout,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  ChartGrid,
  DataAsOf,
  DateRangePicker,
  EmptyState,
  Field,
  FilterBar,
  Input,
  KpiGrid,
  Meter,
  PageHeader,
  PasswordInput,
  SectionHeader,
  Select,
  Skeleton,
  StatTile,
  StatTileSkeleton,
  StatusBadge,
  Table,
  TabLinks,
  Tabs,
  ThemeToggle,
  UrlSelect,
  formatAED,
  formatAEDCompact,
  formatAEDExact,
  formatCompact,
  formatDate,
  formatDateRange,
  formatDateTime,
  formatDelta,
  formatMonth,
  formatNumber,
  formatPercent,
  formatPoints,
  type TableColumn,
  type TableRow,
} from "@/components/ui";
import { DialogDemo, ToastDemo } from "./Interactive";
import { SAMPLE_AS_OF, categories, channels, deals, monthly, owners, stages } from "./sample";

export const metadata: Metadata = { title: "Design system" };

const dealColumns: TableColumn[] = [
  { key: "id", header: "Deal", strong: true, width: "6rem" },
  { key: "account", header: "Account", strong: true },
  { key: "owner", header: "Owner", hideBelow: "md" },
  { key: "stage", header: "Stage" },
  { key: "prob", header: "Prob.", format: "percent", hideBelow: "sm" },
  { key: "close", header: "Close date", format: "date", hideBelow: "lg" },
  { key: "amount", header: "Amount", format: "aed" },
];

const stageTone = { Lead: "neutral", Qualified: "info", Proposal: "accent", Negotiation: "brand", Won: "success" } as const;

const dealRows: TableRow[] = deals.map((d) => ({
  ...d,
  display: { stage: <Badge tone={stageTone[d.stage as keyof typeof stageTone]} dot>{d.stage}</Badge> },
}));

const SWATCHES = [
  ["canvas", "Page plane"],
  ["surface", "Card"],
  ["surface-2", "Raised / header"],
  ["surface-3", "Track / hover"],
  ["ink", "Primary text"],
  ["ink-2", "Secondary text"],
  ["ink-3", "Muted text"],
  ["brand", "Palm green"],
  ["brand-soft", "Brand wash"],
  ["accent", "Date amber"],
  ["accent-soft", "Amber wash"],
  ["exec-bg", "Executive rail"],
] as const;

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line pt-10">
      <SectionHeader title={title} description={description} />
      {children}
    </section>
  );
}

export default function DesignGallery() {
  const revenue = monthly.map((m) => m.revenue);
  const last = monthly[monthly.length - 1];
  const prev = monthly[monthly.length - 2];

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-8">
          <Link href="/" className="rounded-lg">
            <Logo sublabel="Design system" />
          </Link>
          <div className="flex items-center gap-2">
            <Badge tone="warning" dot>
              Sample data
            </Badge>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] space-y-12 px-4 pb-24 pt-8 sm:px-8">
        <PageHeader
          eyebrow="Design system"
          title="Tamra components"
          description="Every building block for the CEO and Sales portals, rendered with sample data. Usage, props and layout patterns are in docs/DESIGN.md."
          actions={
            <>
              <ButtonLink href="/design/shell" variant="secondary" trailingIcon={<ArrowRight className="size-4" />}>
                CEO shell
              </ButtonLink>
              <ButtonLink href="/design/shell?portal=sales" variant="secondary">
                Sales shell
              </ButtonLink>
              <ButtonLink href="/design/auth?variant=ceo" variant="ghost">
                CEO sign-in
              </ButtonLink>
              <ButtonLink href="/design/auth?variant=sales" variant="ghost">
                Sales sign-in
              </ButtonLink>
            </>
          }
        />

        <Section id="tokens" title="Tokens" description="Warm sand neutrals, palm green brand, date amber accent. All colours are CSS variables that swap for dark mode.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {SWATCHES.map(([v, label]) => (
              <div key={v} className="overflow-hidden rounded-xl border border-line bg-surface">
                <div className="h-16 border-b border-line" style={{ background: `var(--${v})` }} />
                <div className="px-3 py-2">
                  <p className="text-[12.5px] font-semibold text-ink">{label}</p>
                  <p className="font-mono text-[11px] text-ink-3">--{v}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-6 mb-2 text-[13px] font-medium text-ink-2">Chart series (fixed order, CVD-validated)</p>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <span key={i} className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[12px] text-ink-2">
                <span className="size-3 rounded-[3px]" style={{ background: `var(--series-${i})` }} /> series-{i}
              </span>
            ))}
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <Card padded>
              <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-3">Display · Fraunces</p>
              <p className="mt-2 font-display text-[34px] leading-tight tracking-[-0.02em]">Good morning</p>
              <p className="mt-1 text-[13px] text-ink-3">Page titles, brand moments. Never numbers.</p>
            </Card>
            <Card padded>
              <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-3">UI · Geist</p>
              <p className="mt-2 text-[34px] font-semibold tracking-[-0.025em]">AED 1.61M</p>
              <p className="mt-1 text-[13px] text-ink-3">Everything else, including every figure.</p>
            </Card>
            <Card padded>
              <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-3">Mono · Geist Mono</p>
              <p className="mt-2 font-mono text-[22px]">INV-2026-0412</p>
              <p className="mt-1 text-[13px] text-ink-3">IDs and code only.</p>
            </Card>
          </div>
        </Section>

        <Section id="format" title="Formatters" description="src/components/ui/format.ts. Percentages take ratios.">
          <Card>
            <Table
              caption="Formatter examples"
              dense
              columns={[
                { key: "fn", header: "Function", strong: true },
                { key: "input", header: "Input" },
                { key: "out", header: "Output", align: "right" },
              ]}
              rows={[
                { id: "1", fn: "formatAED", input: "1234567.8", out: formatAED(1234567.8) },
                { id: "2", fn: "formatAEDExact", input: "1234567.8", out: formatAEDExact(1234567.8) },
                { id: "3", fn: "formatAEDCompact", input: "1234567.8", out: formatAEDCompact(1234567.8) },
                { id: "4", fn: "formatAEDCompact", input: "-845200", out: formatAEDCompact(-845200) },
                { id: "5", fn: "formatCompact", input: "12345", out: formatCompact(12345) },
                { id: "6", fn: "formatNumber", input: "98765.432, 2", out: formatNumber(98765.432, 2) },
                { id: "7", fn: "formatPercent", input: "0.1234", out: formatPercent(0.1234) },
                { id: "8", fn: "formatDelta", input: "0.052", out: formatDelta(0.052) },
                { id: "9", fn: "formatPoints", input: "-0.021", out: formatPoints(-0.021) },
                { id: "10", fn: "formatDate", input: '"2026-11-26"', out: formatDate("2026-11-26") },
                { id: "11", fn: "formatMonth", input: '"2026-11"', out: formatMonth("2026-11") },
                { id: "12", fn: "formatDateRange", input: '"2026-11-01", "2026-11-26"', out: formatDateRange("2026-11-01", "2026-11-26") },
                { id: "13", fn: "formatDateTime", input: '"2026-11-26T10:05:00Z"', out: formatDateTime("2026-11-26T10:05:00Z") },
              ]}
            />
          </Card>
        </Section>

        <Section id="kpi" title="Stat tiles" description="KpiGrid of StatTile. Delta colour = direction x whether up is good.">
          <KpiGrid>
            <StatTile
              label="Revenue, November"
              value={last.revenue}
              format="aedCompact"
              delta={{ value: (last.revenue - prev.revenue) / prev.revenue, label: "vs Oct 2026" }}
              sparkline={<Sparkline data={revenue} ariaLabel="Revenue, last 12 months, rising" />}
              icon={<Wallet />}
            />
            <StatTile
              label="Overdue receivables"
              value={386400}
              format="aedCompact"
              delta={{ value: 0.084, label: "vs Oct 2026", goodWhen: "down" }}
              hint="14 invoices"
            />
            <StatTile label="Win rate" value={0.324} format="percent" delta={{ value: 0.021, label: "vs prior 90 days", kind: "points" }} />
            <StatTile label="Open pipeline" value={21400000} format="aedCompact" delta={{ value: null, label: "no prior period" }} icon={<TrendingUp />} href="#charts" />
          </KpiGrid>
          <div className="mt-4 grid gap-4 md:grid-cols-[2fr_1fr]">
            <StatTile hero label="Net profit, year to date" value={formatAED(3_912_480)} delta={{ value: 0.137, label: "vs 2025 YTD" }} />
            <StatTileSkeleton />
          </div>
        </Section>

        <Section id="charts" title="Charts" description="Themed Recharts wrappers. Each renders a hidden data table; ChartCard adds a Chart/Table toggle.">
          <FilterBar className="mb-4">
            <DateRangePicker asOf={SAMPLE_AS_OF} defaultPreset="12m" />
            <UrlSelect
              param="owner"
              label="Owner"
              placeholder="All owners"
              options={owners.map((o) => ({ value: o.owner, label: o.owner }))}
            />
          </FilterBar>
          <div className="space-y-4">
            <ChartGrid layout="2-1">
              <ChartCard
                title="Revenue vs expenses"
                subtitle="Monthly, AED"
                table={{
                  columns: [
                    { key: "month", header: "Month", format: "month" },
                    { key: "revenue", header: "Revenue", format: "aed" },
                    { key: "expenses", header: "Expenses", format: "aed" },
                  ],
                  rows: monthly.map((m) => ({ id: m.month, ...m })),
                  totals: { revenue: monthly.reduce((a, m) => a + m.revenue, 0), expenses: monthly.reduce((a, m) => a + m.expenses, 0) },
                }}
              >
                <LineChart
                  ariaLabel="Revenue and expenses by month"
                  data={monthly}
                  xKey="month"
                  valueFormat="aed"
                  series={[
                    { key: "revenue", label: "Revenue", slot: 1 },
                    { key: "expenses", label: "Expenses", slot: 2 },
                  ]}
                />
              </ChartCard>
              <ChartCard title="Sales by category" subtitle="Year to date, AED">
                <DonutChart ariaLabel="Sales by product category" data={categories} valueFormat="aed" legendPosition="bottom" size={180} />
              </ChartCard>
            </ChartGrid>
            <ChartGrid layout="2">
              <ChartCard title="Revenue against target" subtitle="Single series with end label and target reference">
                <AreaChart
                  ariaLabel="Revenue by month with target"
                  data={monthly}
                  xKey="month"
                  valueFormat="aed"
                  series={[{ key: "revenue", label: "Revenue", slot: 1 }]}
                  reference={{ value: 1_500_000, label: "Nov target" }}
                />
              </ChartCard>
              <ChartCard title="Revenue by channel" subtitle="Stacked columns, AED">
                <BarChart
                  ariaLabel="Revenue by channel by month"
                  data={channels}
                  categoryKey="month"
                  categoryFormat="monthShort"
                  valueFormat="aed"
                  stacked
                  series={[
                    { key: "direct", label: "Direct", slot: 1 },
                    { key: "partners", label: "Partners", slot: 2 },
                    { key: "tenders", label: "Tenders", slot: 3 },
                  ]}
                />
              </ChartCard>
            </ChartGrid>
            <ChartGrid layout="2">
              <ChartCard title="Won value by owner" subtitle="Ranked bars, year to date">
                <BarChart
                  ariaLabel="Won deal value by owner"
                  data={owners}
                  categoryKey="owner"
                  orientation="bars"
                  valueFormat="aed"
                  series={[{ key: "won", label: "Won", slot: 1 }]}
                />
              </ChartCard>
              <ChartCard title="Deal funnel" subtitle="Count and pipeline value by stage">
                <FunnelChart ariaLabel="Deals by stage" stages={stages} />
              </ChartCard>
            </ChartGrid>
          </div>
        </Section>

        <Section id="table" title="Table" description="Sortable, sticky header, numeric right-aligned with tabular figures, totals row, empty state.">
          <Card>
            <CardHeader
              title="Open deals"
              subtitle="Click a header to sort"
              action={
                <Button variant="secondary" size="sm" leadingIcon={<Download className="size-3.5" />}>
                  Export CSV
                </Button>
              }
            />
            <div className="mt-4">
              <Table
                caption="Open deals"
                columns={dealColumns}
                rows={dealRows}
                initialSort={{ key: "amount", dir: "desc" }}
                totals={{ amount: deals.reduce((a, d) => a + d.amount, 0) }}
                maxHeight={420}
              />
            </div>
          </Card>
          <Card className="mt-4">
            <Table caption="Empty" columns={dealColumns} rows={[]} empty={{ title: "No deals in this range", description: "Try a wider date range." }} />
          </Card>
        </Section>

        <Section id="controls" title="Controls">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card padded>
              <div className="flex flex-wrap gap-2">
                <Button>Primary</Button>
                <Button variant="accent">Accent</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">Danger</Button>
                <Button loading>Saving</Button>
                <Button size="sm">Small</Button>
                <Button size="lg">Large</Button>
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <Badge>Neutral</Badge>
                <Badge tone="brand" dot>
                  Brand
                </Badge>
                <Badge tone="accent">Accent</Badge>
                <Badge tone="info">Info</Badge>
                <StatusBadge status="good">On track</StatusBadge>
                <StatusBadge status="warning">At risk</StatusBadge>
                <StatusBadge status="critical">Overdue</StatusBadge>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <DataAsOf asOf={SAMPLE_AS_OF} syncedAt="2026-11-26T06:00:00Z" />
                <Avatar name="Layla Haddad" />
                <Avatar name="Omar Siddiqui" size="sm" />
                <DialogDemo />
              </div>
              <div className="mt-5">
                <ToastDemo />
              </div>
            </Card>
            <Card padded>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Email" htmlFor="demo-email" hint="Your work address">
                  <Input id="demo-email" type="email" placeholder="name@tamra.ae" leadingIcon={<Mail />} />
                </Field>
                <Field label="Password" htmlFor="demo-pass" error="Incorrect email or password">
                  <PasswordInput id="demo-pass" invalid defaultValue="secret" />
                </Field>
                <Field label="Stage" htmlFor="demo-stage">
                  <Select id="demo-stage" placeholder="All stages" options={stages.map((s) => ({ value: s.name, label: s.name }))} />
                </Field>
                <Field label="Search" htmlFor="demo-search">
                  <Input id="demo-search" placeholder="Account or deal" leadingIcon={<Search />} />
                </Field>
              </div>
              <div className="mt-6 space-y-4">
                <Meter label="Layla Haddad · Q4 target" value={1.08} />
                <Meter label="Priya Nair · Q4 target" value={0.86} />
                <Meter label="Sara Al Mansoori · Q4 target" value={0.41} />
              </div>
            </Card>
          </div>
        </Section>

        <Section id="tabs" title="Tabs, callouts, empty and loading states">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card padded>
              <Tabs
                tabs={[
                  { id: "a", label: "Receivables", content: <p className="text-[14px] text-ink-2">Receivables panel content.</p> },
                  { id: "b", label: "Payables", content: <p className="text-[14px] text-ink-2">Payables panel content.</p> },
                  { id: "c", label: "Cash", content: <p className="text-[14px] text-ink-2">Cash panel content.</p> },
                ]}
              />
              <div className="mt-6">
                <Tabs
                  variant="pill"
                  tabs={[
                    { id: "m", label: "Monthly", content: null },
                    { id: "q", label: "Quarterly", content: null },
                    { id: "y", label: "Yearly", content: null },
                  ]}
                />
              </div>
              <div className="mt-2">
                <TabLinks
                  variant="underline"
                  items={[
                    { href: "/design", label: "Gallery" },
                    { href: "/design/shell", label: "Shell" },
                    { href: "/design/auth", label: "Auth" },
                  ]}
                />
              </div>
            </Card>
            <div className="space-y-3">
              <Callout tone="warning" title="3 invoices are more than 60 days overdue">
                AED 128,400 across 2 customers.
              </Callout>
              <Callout tone="danger" title="Sync failed">
                Showing data as of 24 Nov 2026.
              </Callout>
              <Callout tone="success" title="Target reached">
                November sales passed target on 21 Nov.
              </Callout>
              <Callout tone="info">Figures exclude VAT unless stated.</Callout>
            </div>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Card>
              <EmptyState
                title="No alerts right now"
                description="You will see overdue invoices, stalled deals and stock issues here."
                action={<Button variant="secondary" size="sm">Configure alerts</Button>}
              />
            </Card>
            <Card>
              <CardHeader title="Loading" subtitle="Skeletons for first load only" />
              <CardBody className="space-y-3">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-32 w-full" />
              </CardBody>
              <CardFooter>
                <span>Footer text</span>
                <Link href="#" className="font-medium text-brand-ink">
                  View all
                </Link>
              </CardFooter>
            </Card>
          </div>
        </Section>
      </main>
    </div>
  );
}
