import Link from "next/link";
import { Card, DateRangePicker, FilterBar, PageHeader, Stack, Table, UrlSelect, dateRangeFromSearchParams, formatDateRange, formatNumber } from "@/components/ui";
import { Pager } from "@/components/sales/Pager";
import { SearchInput } from "@/components/sales/SearchInput";
import { StageBadge } from "@/components/sales/StageBadge";
import { requireUser } from "@/lib/auth";
import { DEAL_STAGES, getDataAsOf, listDeals, listOwners, type DealSort, type DealStage } from "@/lib/data";
import { flatParams, oneOf, pageParam, param, type SearchParams } from "../_lib/params";
import { ExportButton } from "@/components/extras/ExportButton";

export const metadata = { title: "Deals" };

const SORTS = {
  "closeDate-desc": { sort: "closeDate", dir: "desc", label: "Close date, newest" },
  "closeDate-asc": { sort: "closeDate", dir: "asc", label: "Close date, oldest" },
  "amount-desc": { sort: "amount", dir: "desc", label: "Amount, high to low" },
  "amount-asc": { sort: "amount", dir: "asc", label: "Amount, low to high" },
  "createdAt-desc": { sort: "createdAt", dir: "desc", label: "Opened, newest" },
  "dealName-asc": { sort: "dealName", dir: "asc", label: "Deal name, A–Z" },
} as const satisfies Record<string, { sort: DealSort; dir: "asc" | "desc"; label: string }>;
type SortKey = keyof typeof SORTS;

const STATUSES = ["open", "won", "lost", "closed"] as const;
const STAGE_IDS = DEAL_STAGES.map((s) => s.stage) as DealStage[];

export default async function DealsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser(["sales", "ceo"]);
  const sp = await searchParams;
  const asOf = await getDataAsOf();
  const range = dateRangeFromSearchParams(sp, asOf, "all");
  const owners = await listOwners(user);
  const requested = param(sp, "owner");
  const ownerId = requested && owners.some((o) => o.id === requested) ? requested : undefined;
  const status = oneOf(sp, "status", STATUSES);
  const stage = oneOf(sp, "stage", STAGE_IDS);
  const sortKey: SortKey = oneOf(sp, "sort", Object.keys(SORTS) as SortKey[]) ?? (status === "open" || stage && DEAL_STAGES.find((s) => s.stage === stage)?.isOpen ? "amount-desc" : "closeDate-desc");
  const search = param(sp, "q");

  const page = await listDeals(user, {
    ownerId,
    status,
    stage,
    search,
    from: range.from ?? undefined,
    to: range.preset === "all" ? undefined : range.to,
    sort: SORTS[sortKey].sort,
    dir: SORTS[sortKey].dir,
    page: pageParam(sp),
    pageSize: 25,
  });

  const filtersOn = Boolean(ownerId || status || stage || search || range.preset !== "all");
  const rangeNote = range.preset !== "all" && range.from ? ` Close date ${formatDateRange(range.from, range.to)}: open deals (no close date) are excluded.` : "";

  return (
    <Stack>
      <PageHeader
        eyebrow="CRM"
        title="Deals"
        description={`${formatNumber(page.total)} deal${page.total === 1 ? "" : "s"}${filtersOn ? " match your filters" : " in the CRM"}.${rangeNote}`}
        actions={<ExportButton dataset="deals" label="Export CSV" params={{ from: range.from, to: range.to, owner: ownerId }} />}
      />
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:p-5 lg:flex-row lg:items-center">
          <SearchInput placeholder="Search deal or company" label="Search deals" className="lg:w-72" />
          <FilterBar className="flex-1">
            <UrlSelect param="status" label="Status" placeholder="Any status" size="sm" options={[
              { value: "open", label: "Open" },
              { value: "won", label: "Won" },
              { value: "lost", label: "Lost" },
              { value: "closed", label: "Closed (won or lost)" },
            ]} />
            <UrlSelect param="stage" label="Stage" placeholder="Any stage" size="sm" options={DEAL_STAGES.map((s) => ({ value: s.stage, label: s.label }))} />
            <UrlSelect param="owner" label="Account manager" placeholder="All owners" size="sm" options={owners.map((o) => ({ value: o.id, label: o.id === user.ownerId ? `${o.name} (me)` : o.name }))} />
            <DateRangePicker asOf={asOf} defaultPreset="all" />
            <UrlSelect param="sort" label="Sort" size="sm" options={Object.entries(SORTS).map(([value, s]) => ({ value, label: s.label }))} placeholder={`Sort: ${SORTS[sortKey].label}`} />
          </FilterBar>
        </div>
        <Table
          caption="Deals"
          columns={[
            { key: "dealName", header: "Deal", strong: true, sortable: false },
            { key: "companyName", header: "Company", hideBelow: "lg", sortable: false },
            { key: "ownerName", header: "Owner", hideBelow: "md", sortable: false },
            { key: "stage", header: "Stage", sortable: false },
            { key: "closeDate", header: "Closed", format: "date", hideBelow: "sm", sortable: false },
            { key: "amount", header: "Amount", format: "aed", sortable: false },
          ]}
          rows={page.rows.map((d) => ({
            id: d.id,
            dealName: d.dealName,
            companyName: d.companyName,
            ownerName: d.ownerName,
            stage: d.stageLabel,
            closeDate: d.closeDate,
            amount: d.amount,
            display: {
              dealName: (
                <Link href={`/sales/deals/${encodeURIComponent(d.id)}`} className="block max-w-[22rem] truncate font-semibold text-ink hover:text-brand-ink hover:underline">
                  {d.dealName}
                  <span className="block text-[12px] font-normal text-ink-3">{d.id}</span>
                </Link>
              ),
              companyName: d.companyId ? (
                <Link href={`/sales/customers/${encodeURIComponent(d.companyId)}`} className="hover:text-brand-ink hover:underline">
                  {d.companyName ?? d.companyId}
                </Link>
              ) : undefined,
              stage: <StageBadge stage={d.stage} label={d.stageLabel} short />,
            },
          }))}
          empty={{ title: "No deals match", description: "Try clearing a filter or widening the date range." }}
        />
        <Pager basePath="/sales/deals" params={flatParams(sp)} page={page.page} pageCount={page.pageCount} total={page.total} pageSize={page.pageSize} noun="deals" />
      </Card>
    </Stack>
  );
}
