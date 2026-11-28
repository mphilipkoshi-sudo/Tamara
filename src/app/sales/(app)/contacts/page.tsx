import { Contact, Handshake, Sparkles, UserPlus } from "lucide-react";
import Link from "next/link";
import { BarChart, ChartCard, DonutChart } from "@/components/charts";
import {
  Badge,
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
  formatDate,
  formatDateRange,
  formatNumber,
  formatPercent,
} from "@/components/ui";
import { Pager } from "@/components/sales/Pager";
import { SearchInput } from "@/components/sales/SearchInput";
import { requireUser } from "@/lib/auth";
import { getContactsByCampaign, getContactsByLeadSource, getDataAsOf, listOwners } from "@/lib/data";
import { flatParams, oneOf, pageParam, param, type SearchParams } from "../_lib/params";
import { listContacts } from "../_lib/queries";
import { ExportButton } from "@/components/extras/ExportButton";

export const metadata = { title: "Contacts" };

// Stable colour slot per lead source, so a source keeps its colour across filters.
const SOURCE_SLOT: Record<string, number> = { google: 3, meta: 5, linkedin: 7 };
const SOURCE_LABEL: Record<string, string> = { google: "Google", meta: "Meta", linkedin: "LinkedIn" };
const label = (s: string) => SOURCE_LABEL[s] ?? s.charAt(0).toUpperCase() + s.slice(1);
const LIFECYCLES = ["lead", "opportunity", "customer"] as const;

export default async function ContactsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser(["sales", "ceo"]);
  const sp = await searchParams;
  const asOf = await getDataAsOf();
  const range = dateRangeFromSearchParams(sp, asOf, "all");
  const owners = await listOwners(user);
  const requested = param(sp, "owner");
  const ownerId = requested && owners.some((o) => o.id === requested) ? requested : undefined;
  const f = { ownerId, from: range.from ?? undefined, to: range.to };

  const [sources, campaigns] = await Promise.all([getContactsByLeadSource(user, f), getContactsByCampaign(user, f)]);
  const sourceIds = sources.map((s) => s.leadSource);
  const leadSource = oneOf(sp, "source", sourceIds);
  const lifecycle = oneOf(sp, "lifecycle", LIFECYCLES);
  const campaignId = oneOf(sp, "campaign", campaigns.map((c) => c.campaignId ?? "").filter(Boolean));
  const list = await listContacts(user, { ...f, leadSource, lifecycleStage: lifecycle, campaignId, search: param(sp, "q"), page: pageParam(sp), pageSize: 25 });

  const total = sources.reduce((s, r) => s + r.contacts, 0);
  const opps = sources.reduce((s, r) => s + r.opportunities, 0);
  const customers = sources.reduce((s, r) => s + r.customers, 0);
  const leads = sources.reduce((s, r) => s + r.leads, 0);
  const periodLabel = range.from ? `created ${formatDateRange(range.from, range.to)}` : "all time";

  return (
    <Stack>
      <PageHeader
        eyebrow="CRM"
        title="Contacts"
        description={`Where contacts come from and how far they have moved, by lead source and campaign id (${periodLabel}).`}
        actions={
          <FilterBar>
            <UrlSelect param="owner" label="Account manager" placeholder="All account managers" size="sm" options={owners.map((o) => ({ value: o.id, label: o.id === user.ownerId ? `${o.name} (me)` : o.name }))} />
            <DateRangePicker asOf={asOf} defaultPreset="all" />
            <ExportButton dataset="contacts" label="Export CSV" params={{ from: range.from, to: range.to, owner: ownerId }} />
          </FilterBar>
        }
      />

      <KpiGrid>
        <StatTile label="Contacts" value={total} format="number" icon={<Contact aria-hidden />} hint={periodLabel} />
        <StatTile label="Leads" value={leads} format="number" icon={<UserPlus aria-hidden />} hint={`${formatPercent(total ? leads / total : null)} of contacts`} />
        <StatTile label="Opportunities" value={opps} format="number" icon={<Sparkles aria-hidden />} hint={`${formatPercent(total ? opps / total : null)} of contacts`} />
        <StatTile label="Customers" value={customers} format="number" icon={<Handshake aria-hidden />} hint={`${formatPercent(total ? customers / total : null)} customer rate`} />
      </KpiGrid>

      <ChartGrid layout="1-2">
        <ChartCard
          title="By lead source"
          subtitle="Share of contacts"
          table={{
            columns: [
              { key: "source", header: "Source", strong: true },
              { key: "contacts", header: "Contacts", format: "number" },
              { key: "customerRate", header: "Customer rate", format: "percent" },
            ],
            rows: sources.map((s) => ({ id: s.leadSource, source: label(s.leadSource), contacts: s.contacts, customerRate: s.customerRate })),
            totals: { contacts: total },
          }}
        >
          <DonutChart
            ariaLabel="Contacts by lead source"
            data={sources.map((s) => ({ name: label(s.leadSource), value: s.contacts, slot: SOURCE_SLOT[s.leadSource] }))}
            valueFormat="number"
            centerLabel="Contacts"
            legendPosition="bottom"
            size={180}
          />
        </ChartCard>
        <ChartCard
          title="Lifecycle by source"
          subtitle="Where each source's contacts are now"
          table={{
            columns: [
              { key: "source", header: "Source", strong: true },
              { key: "leads", header: "Leads", format: "number" },
              { key: "opportunities", header: "Opportunities", format: "number" },
              { key: "customers", header: "Customers", format: "number" },
            ],
            rows: sources.map((s) => ({ id: s.leadSource, source: label(s.leadSource), leads: s.leads, opportunities: s.opportunities, customers: s.customers })),
            totals: { leads, opportunities: opps, customers },
          }}
        >
          <BarChart
            ariaLabel="Contacts by lifecycle stage for each lead source"
            data={sources.map((s) => ({ source: label(s.leadSource), leads: s.leads, opportunities: s.opportunities, customers: s.customers }))}
            categoryKey="source"
            orientation="bars"
            stacked
            valueFormat="number"
            series={[
              { key: "leads", label: "Lead", slot: 6 },
              { key: "opportunities", label: "Opportunity", slot: 2 },
              { key: "customers", label: "Customer", slot: 1 },
            ]}
            categoryWidth={90}
          />
        </ChartCard>
      </ChartGrid>

      <Card className="overflow-hidden">
        <CardHeader title="By campaign" subtitle="Contacts carrying each campaign id. Spend and campaign results live with Marketing and are not shown here." />
        <div className="mt-4">
          <Table
            caption="Contacts by campaign id"
            maxHeight={420}
            initialSort={{ key: "contacts", dir: "desc" }}
            columns={[
              { key: "campaignId", header: "Campaign id", strong: true },
              { key: "source", header: "Source" },
              { key: "contacts", header: "Contacts", format: "number" },
              { key: "opportunities", header: "Opportunities", format: "number", hideBelow: "md" },
              { key: "customers", header: "Customers", format: "number", hideBelow: "sm" },
              { key: "customerRate", header: "Customer rate", format: "percent" },
            ]}
            rows={campaigns.map((c) => ({
              id: c.campaignId ?? "none",
              campaignId: c.campaignId ?? "None",
              source: label(c.leadSource),
              contacts: c.contacts,
              opportunities: c.opportunities,
              customers: c.customers,
              customerRate: c.customerRate,
              display: c.campaignId
                ? { campaignId: <Link href={`/sales/contacts?${new URLSearchParams({ ...flatParams(sp), campaign: c.campaignId, page: "1" }).toString()}#people`} className="hover:text-brand-ink hover:underline">{c.campaignId}</Link> }
                : undefined,
            }))}
            totals={{ contacts: total, opportunities: opps, customers }}
          />
        </div>
      </Card>

      <Card className="overflow-hidden" id="people">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:p-5 lg:flex-row lg:items-center">
          <div className="min-w-0 lg:mr-auto">
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">People</h3>
            <p className="mt-0.5 text-[13px] text-ink-3">{formatNumber(list.total)} contacts, newest first</p>
          </div>
          <SearchInput placeholder="Name, email or company" label="Search contacts" className="lg:w-64" />
          <FilterBar>
            <UrlSelect param="source" label="Lead source" placeholder="Any source" size="sm" options={sourceIds.map((s) => ({ value: s, label: label(s) }))} />
            <UrlSelect param="lifecycle" label="Lifecycle stage" placeholder="Any stage" size="sm" options={LIFECYCLES.map((l) => ({ value: l, label: l.charAt(0).toUpperCase() + l.slice(1) }))} />
            <UrlSelect param="campaign" label="Campaign id" placeholder="Any campaign" size="sm" options={campaigns.filter((c) => c.campaignId).map((c) => ({ value: c.campaignId!, label: c.campaignId! }))} />
          </FilterBar>
        </div>
        <Table
          caption="Contacts"
          columns={[
            { key: "name", header: "Name", strong: true, sortable: false },
            { key: "companyName", header: "Company", hideBelow: "md", sortable: false },
            { key: "ownerName", header: "Owner", hideBelow: "lg", sortable: false },
            { key: "source", header: "Source", hideBelow: "sm", sortable: false },
            { key: "campaignId", header: "Campaign", hideBelow: "lg", sortable: false },
            { key: "lifecycleStage", header: "Lifecycle", sortable: false },
            { key: "createdAt", header: "Created", format: "date", hideBelow: "md", sortable: false },
          ]}
          rows={list.rows.map((c) => ({
            id: c.id,
            name: c.name,
            companyName: c.companyName,
            ownerName: c.ownerName,
            source: c.leadSource ? label(c.leadSource) : null,
            campaignId: c.campaignId,
            lifecycleStage: c.lifecycleStage,
            createdAt: c.createdAt?.slice(0, 10) ?? null,
            display: {
              name: (
                <span className="block min-w-0">
                  <span className="block truncate">{c.name}</span>
                  <span className="block truncate text-[12px] font-normal text-ink-3">{c.jobTitle ?? c.email ?? c.id}</span>
                </span>
              ),
              companyName: c.companyId ? (
                <Link href={`/sales/customers/${encodeURIComponent(c.companyId)}`} className="hover:text-brand-ink hover:underline">
                  {c.companyName ?? c.companyId}
                </Link>
              ) : undefined,
              lifecycleStage: (
                <Badge tone={c.lifecycleStage === "customer" ? "success" : c.lifecycleStage === "opportunity" ? "accent" : "neutral"}>
                  <span className="capitalize">{c.lifecycleStage ?? "–"}</span>
                </Badge>
              ),
              createdAt: c.createdAt ? formatDate(c.createdAt.slice(0, 10)) : undefined,
            },
          }))}
          empty={{ title: "No contacts match", description: "Try clearing a filter." }}
        />
        <Pager basePath="/sales/contacts" params={flatParams(sp)} page={list.page} pageCount={list.pageCount} total={list.total} pageSize={list.pageSize} noun="contacts" />
      </Card>
    </Stack>
  );
}
