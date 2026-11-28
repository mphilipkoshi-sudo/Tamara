import { Building2, CircleDollarSign, Handshake, Trophy } from "lucide-react";
import Link from "next/link";
import { BarChart, ChartCard } from "@/components/charts";
import {
  Card,
  CardHeader,
  ChartGrid,
  DateRangePicker,
  FilterBar,
  KpiGrid,
  PageHeader,
  Stack,
  StatTile,
  Table,
  UrlSelect,
  dateRangeFromSearchParams,
  formatDateRange,
  formatNumber,
} from "@/components/ui";
import { SearchInput } from "@/components/sales/SearchInput";
import { requireUser } from "@/lib/auth";
import { getDataAsOf, getDealsByCompany, listOwners } from "@/lib/data";
import { param, type SearchParams } from "../_lib/params";
import { ExportButton } from "@/components/extras/ExportButton";

export const metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser(["sales", "ceo"]);
  const sp = await searchParams;
  const asOf = await getDataAsOf();
  const range = dateRangeFromSearchParams(sp, asOf, "all");
  const owners = await listOwners(user);
  const requested = param(sp, "owner");
  const ownerId = requested && owners.some((o) => o.id === requested) ? requested : undefined;
  const q = param(sp, "q")?.toLowerCase();

  // Every company with deal history (220 today; limit is the query layer's max).
  const all = await getDealsByCompany(user, { ownerId, from: range.from ?? undefined, to: range.to, limit: 500 });
  const ownerName = new Map(owners.map((o) => [o.id, o.name]));
  const rows = q
    ? all.filter((c) => [c.companyName, c.industry, c.city, c.country].some((v) => v?.toLowerCase().includes(q)))
    : all;
  const periodLabel = range.from ? formatDateRange(range.from, range.to) : "all time";
  const sum = (k: "wonAmount" | "openAmount" | "wonCount" | "openCount" | "dealCount" | "lostCount") => rows.reduce((s, c) => s + c[k], 0);
  const top = [...rows].filter((c) => c.wonAmount > 0).sort((a, b) => b.wonAmount - a.wonAmount).slice(0, 10);
  const byIndustry = new Map<string, number>();
  for (const c of rows) if (c.wonAmount > 0) byIndustry.set(c.industry ?? "Other", (byIndustry.get(c.industry ?? "Other") ?? 0) + c.wonAmount);
  const industries = [...byIndustry.entries()].map(([industry, won]) => ({ industry, won: Math.round(won * 100) / 100 })).sort((a, b) => b.won - a.won);

  return (
    <Stack>
      <PageHeader
        eyebrow="CRM"
        title="Customers"
        description={`Companies with deal history. Won and lost figures use deals closed in the period (${periodLabel}); open figures are the live pipeline.`}
        actions={
          <FilterBar>
            <UrlSelect param="owner" label="Account manager" placeholder="All account managers" size="sm" options={owners.map((o) => ({ value: o.id, label: o.id === user.ownerId ? `${o.name} (me)` : o.name }))} />
            <DateRangePicker asOf={asOf} defaultPreset="all" />
            <ExportButton dataset="companies" label="Export CSV" params={{ owner: ownerId }} />
          </FilterBar>
        }
      />

      <KpiGrid>
        <StatTile label="Companies" value={rows.length} format="number" icon={<Building2 aria-hidden />} hint={`${formatNumber(sum("dealCount"))} deals in total`} />
        <StatTile label="Customers with wins" value={rows.filter((c) => c.wonCount > 0).length} format="number" icon={<Handshake aria-hidden />} hint={periodLabel} />
        <StatTile label="Closed won" value={sum("wonAmount")} format="aedCompact" icon={<Trophy aria-hidden />} hint={`${formatNumber(sum("wonCount"))} deals · ${periodLabel}`} />
        <StatTile label="Open pipeline" value={sum("openAmount")} format="aedCompact" icon={<CircleDollarSign aria-hidden />} hint={`${formatNumber(sum("openCount"))} open deals`} />
      </KpiGrid>

      <ChartGrid layout="2-1">
        <ChartCard
          title="Top customers"
          subtitle={`By closed-won value · ${periodLabel}`}
          table={{
            columns: [
              { key: "companyName", header: "Company", strong: true },
              { key: "wonCount", header: "Won deals", format: "number" },
              { key: "wonAmount", header: "Won", format: "aed" },
            ],
            rows: top.map((c) => ({ id: c.companyId, companyName: c.companyName, wonCount: c.wonCount, wonAmount: c.wonAmount })),
          }}
        >
          {top.length ? (
            <BarChart ariaLabel="Top customers by closed-won value" data={top.map((c) => ({ name: c.companyName, won: c.wonAmount }))} categoryKey="name" orientation="bars" valueFormat="aedCompact" series={[{ key: "won", label: "Closed won", slot: 1 }]} categoryWidth={160} />
          ) : (
            <p className="py-10 text-center text-[13px] text-ink-3">No closed-won deals in this period.</p>
          )}
        </ChartCard>
        <ChartCard
          title="Won by industry"
          subtitle={periodLabel}
          table={{
            columns: [
              { key: "industry", header: "Industry", strong: true },
              { key: "won", header: "Won", format: "aed" },
            ],
            rows: industries.map((r) => ({ id: r.industry, ...r })),
            totals: { won: sum("wonAmount") },
          }}
        >
          {industries.length ? (
            <BarChart ariaLabel="Closed-won value by industry" data={industries.slice(0, 8)} categoryKey="industry" orientation="bars" valueFormat="aedCompact" series={[{ key: "won", label: "Closed won", slot: 3 }]} categoryWidth={120} />
          ) : (
            <p className="py-10 text-center text-[13px] text-ink-3">No closed-won deals in this period.</p>
          )}
        </ChartCard>
      </ChartGrid>

      <Card className="overflow-hidden">
        <CardHeader
          title="All customers"
          subtitle={`${formatNumber(rows.length)} companies · click a column to sort`}
          action={<SearchInput placeholder="Company, industry, city" label="Search customers" className="w-44 sm:w-64" />}
        />
        <div className="mt-4">
          <Table
            caption="Customers with deal history"
            maxHeight={640}
            initialSort={{ key: "wonAmount", dir: "desc" }}
            columns={[
              { key: "companyName", header: "Company", strong: true },
              { key: "industry", header: "Industry", hideBelow: "lg" },
              { key: "city", header: "City", hideBelow: "lg" },
              { key: "owner", header: "Owner", hideBelow: "md" },
              { key: "dealCount", header: "Deals", format: "number", hideBelow: "sm" },
              { key: "openAmount", header: "Open", format: "aedCompact", hideBelow: "md" },
              { key: "wonCount", header: "Won", format: "number", hideBelow: "sm" },
              { key: "wonAmount", header: "Won value", format: "aed" },
              { key: "lastWonDate", header: "Last win", format: "date", hideBelow: "lg" },
            ]}
            rows={rows.map((c) => ({
              id: c.companyId,
              companyName: c.companyName,
              industry: c.industry,
              city: c.city,
              owner: c.ownerId ? (ownerName.get(c.ownerId) ?? c.ownerId) : null,
              dealCount: c.dealCount,
              openAmount: c.openAmount,
              wonCount: c.wonCount,
              wonAmount: c.wonAmount,
              lastWonDate: c.lastWonDate,
              display: {
                companyName: (
                  <Link href={`/sales/customers/${encodeURIComponent(c.companyId)}`} className="hover:text-brand-ink hover:underline">
                    {c.companyName}
                  </Link>
                ),
              },
            }))}
            totals={{ dealCount: sum("dealCount"), openAmount: sum("openAmount"), wonCount: sum("wonCount"), wonAmount: sum("wonAmount") }}
            empty={{ title: "No customers match", description: "Try a different search or account manager." }}
          />
        </div>
      </Card>
    </Stack>
  );
}
