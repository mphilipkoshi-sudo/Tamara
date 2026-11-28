import Link from "next/link";
import { BellRing, OctagonAlert, AlertTriangle, Info } from "lucide-react";
import { requireUser } from "@/lib/auth";
import {
  CATEGORY_META,
  CPL_WARNING_MULTIPLE,
  CPL_WINDOW_DAYS,
  getAlertReport,
  LARGE_OVERDUE_AED,
  LATE_ORDER_CRITICAL_DAYS,
  LONG_OVERDUE_DAYS,
  STUCK_DEAL_DAYS,
  TARGET_PACE_WARNING,
  type Alert,
  type AlertCategory,
  type AlertSeverity,
} from "@/lib/alerts";
import { AlertItem, ExportButton } from "@/components/extras";
import { SEVERITY_LABEL } from "@/components/extras/alert-visuals";
import {
  Callout,
  Card,
  CardHeader,
  EmptyState,
  FilterBar,
  KpiGrid,
  PageHeader,
  Stack,
  StatTile,
  UrlSelect,
  cn,
  formatAED,
  formatDate,
} from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Alerts · Tamra" };

type SearchParams = Record<string, string | string[] | undefined>;

const SEVERITIES: AlertSeverity[] = ["critical", "warning", "info"];
const CATEGORIES = Object.keys(CATEGORY_META) as AlertCategory[];
const GROUP_LIMIT = 8;

function first(sp: SearchParams, k: string) {
  const v = sp[k];
  return (Array.isArray(v) ? v[0] : v) || undefined;
}

function hrefWith(sp: SearchParams, patch: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    const s = Array.isArray(v) ? v[0] : v;
    if (s) q.set(k, s);
  }
  for (const [k, v] of Object.entries(patch)) {
    if (v) q.set(k, v);
    else q.delete(k);
  }
  const s = q.toString();
  return s ? `/ceo/alerts?${s}` : "/ceo/alerts";
}

const SEV_ICON = { critical: OctagonAlert, warning: AlertTriangle, info: Info } as const;

export default async function AlertsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser(["ceo"]);
  const sp = await searchParams;
  const severity = SEVERITIES.find((s) => s === first(sp, "severity"));
  const category = CATEGORIES.find((c) => c === first(sp, "category"));
  const group: "category" | "severity" = first(sp, "group") === "severity" ? "severity" : "category";

  const report = await getAlertReport(user);
  const filtered = report.alerts.filter((a) => (!severity || a.severity === severity) && (!category || a.category === category));

  const groups: { key: string; label: string; icon: typeof Info; items: Alert[]; filterHref: string }[] =
    group === "category"
      ? CATEGORIES.map((c) => ({
          key: c,
          label: CATEGORY_META[c].label,
          icon: BellRing,
          items: filtered.filter((a) => a.category === c),
          filterHref: hrefWith(sp, { category: c }),
        }))
      : SEVERITIES.map((s) => ({
          key: s,
          label: SEVERITY_LABEL[s],
          icon: SEV_ICON[s],
          items: filtered.filter((a) => a.severity === s),
          filterHref: hrefWith(sp, { severity: s }),
        }));
  const showAll = Boolean(category || severity);

  return (
    <Stack>
      <PageHeader
        eyebrow="Tools"
        title="Alerts"
        description={`Rules run against the latest synced records, as of ${formatDate(report.asOf)}. Most severe and largest amounts first.`}
        actions={
          <FilterBar>
            <UrlSelect
              param="severity"
              label="Severity"
              placeholder="All severities"
              size="sm"
              options={SEVERITIES.map((s) => ({ value: s, label: `${SEVERITY_LABEL[s]} (${report.counts.bySeverity[s]})` }))}
            />
            <UrlSelect
              param="category"
              label="Category"
              placeholder="All categories"
              size="sm"
              options={CATEGORIES.map((c) => ({ value: c, label: `${CATEGORY_META[c].label} (${report.counts.byCategory[c] ?? 0})` }))}
            />
            <UrlSelect
              param="group"
              label="Group by"
              size="sm"
              options={[
                { value: "", label: "Group by category" },
                { value: "severity", label: "Group by severity" },
              ]}
            />
            <ExportButton dataset="alerts" />
          </FilterBar>
        }
      />

      {report.failed.length ? (
        <Callout tone="warning" title="Some checks could not run">
          {report.failed.map((c) => CATEGORY_META[c].label).join(", ")} could not be checked just now. The other alerts are complete.
        </Callout>
      ) : null}

      <KpiGrid>
        <StatTile label="Open alerts" value={report.counts.total} format="number" icon={<BellRing aria-hidden />} hero
          hint={`${Object.keys(report.counts.byCategory).length} areas affected`} />
        {SEVERITIES.map((s) => {
          const Icon = SEV_ICON[s];
          return (
            <StatTile
              key={s}
              label={SEVERITY_LABEL[s]}
              value={report.counts.bySeverity[s]}
              format="number"
              icon={<Icon aria-hidden />}
              href={hrefWith(sp, { severity: severity === s ? undefined : s })}
              hint={severity === s ? "Filtered · click to clear" : "Click to filter"}
            />
          );
        })}
      </KpiGrid>

      {/* Category chips: quick filter with counts */}
      <nav aria-label="Alert categories" className="-mt-2 flex flex-wrap gap-2">
        <Link
          href={hrefWith(sp, { category: undefined })}
          className={cn(
            "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors",
            !category ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-surface text-ink-2 hover:bg-surface-2",
          )}
          aria-current={!category ? "true" : undefined}
        >
          All <span className="tabular text-ink-3">{report.counts.total}</span>
        </Link>
        {CATEGORIES.filter((c) => report.counts.byCategory[c]).map((c) => (
          <Link
            key={c}
            href={hrefWith(sp, { category: category === c ? undefined : c })}
            className={cn(
              "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors",
              category === c ? "border-brand bg-brand-soft text-brand-ink" : "border-line bg-surface text-ink-2 hover:bg-surface-2",
            )}
            aria-current={category === c ? "true" : undefined}
          >
            {CATEGORY_META[c].label} <span className="tabular text-ink-3">{report.counts.byCategory[c]}</span>
          </Link>
        ))}
      </nav>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            title={report.counts.total ? "No alerts match these filters" : "All clear"}
            description={report.counts.total ? "Try another severity or category." : "No rule found anything that needs attention."}
          />
        </Card>
      ) : (
        groups
          .filter((g) => g.items.length)
          .map((g) => {
            const items = showAll ? g.items : g.items.slice(0, GROUP_LIMIT);
            const crit = g.items.filter((a) => a.severity === "critical").length;
            return (
              <Card key={g.key}>
                <CardHeader
                  title={
                    <span className="flex items-center gap-2">
                      {g.label}
                      <span className="tabular rounded-full bg-surface-3 px-2 py-0.5 text-[12px] font-medium text-ink-2">{g.items.length}</span>
                    </span>
                  }
                  subtitle={group === "category" && crit ? `${crit} critical` : undefined}
                  action={
                    !showAll && g.items.length > GROUP_LIMIT ? (
                      <Link href={g.filterHref} className="text-[13px] font-medium text-brand-ink hover:underline">
                        Show all {g.items.length}
                      </Link>
                    ) : null
                  }
                />
                <ul className="divide-y divide-line px-2 pb-2 pt-2 sm:px-3">
                  {items.map((a) => (
                    <li key={a.id}>
                      <AlertItem alert={a} />
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })
      )}

      <Card tone="sunken" padded>
        <h2 className="text-[13px] font-semibold text-ink">How alerts are raised</h2>
        <ul className="mt-2 grid gap-x-8 gap-y-1.5 text-[13px] leading-5 text-ink-3 md:grid-cols-2">
          <li>Receivables: every customer with overdue invoices; critical when more than {formatAED(LARGE_OVERDUE_AED)} is over {LONG_OVERDUE_DAYS} days past due.</li>
          <li>Inventory: products at or below reorder level; critical when nothing is on order and stock is out or orders are waiting.</li>
          <li>Orders: orders waiting for stock (critical when incoming stock will not cover them) and open orders past the promised date (critical after {LATE_ORDER_CRITICAL_DAYS} days).</li>
          <li>Pipeline: open deals older than {STUCK_DEAL_DAYS} days since created (the CRM has no stage history), or past their close date.</li>
          <li>Targets: account managers below {Math.round(TARGET_PACE_WARNING * 100)}% of their pro-rated month-to-date target.</li>
          <li>Marketing: campaigns with a cost per lead {CPL_WARNING_MULTIPLE}× or more the average over the last {CPL_WINDOW_DAYS} days.</li>
        </ul>
      </Card>
    </Stack>
  );
}
