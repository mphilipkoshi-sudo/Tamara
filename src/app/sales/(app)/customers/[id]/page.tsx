import { ArrowLeft, Building2, CircleDollarSign, MapPin, Percent, Trophy, Users } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, Badge, Card, CardHeader, KpiGrid, Stack, StatTile, Table, formatDate, formatNumber } from "@/components/ui";
import { Pager } from "@/components/sales/Pager";
import { StageBadge } from "@/components/sales/StageBadge";
import { requireUser } from "@/lib/auth";
import { listDeals } from "@/lib/data";
import { flatParams, pageParam, type SearchParams } from "../../_lib/params";
import { getCompanyProfile, listContacts } from "../../_lib/queries";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: decodeURIComponent(id) };
}

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const user = await requireUser(["sales", "ceo"]);
  const { id: raw } = await params;
  const sp = await searchParams;
  const id = decodeURIComponent(raw);
  const company = await getCompanyProfile(user, id);
  if (!company) notFound();

  const [deals, people] = await Promise.all([
    listDeals(user, { companyId: id, sort: "createdAt", dir: "desc", page: pageParam(sp), pageSize: 20 }),
    listContacts(user, { companyId: id, pageSize: 12 }),
  ]);
  const closed = company.wonCount + company.lostCount;

  return (
    <Stack>
      <div>
        <Link href="/sales/customers" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> All customers
        </Link>
      </div>

      <section className="tamra-grain relative overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-card sm:p-7">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-accent-soft blur-2xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-ink ring-1 ring-inset ring-line">
            <Building2 className="size-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{company.id}</Badge>
              {company.lifecycle ? <Badge tone="success" dot><span className="capitalize">{company.lifecycle}</span></Badge> : null}
              {company.industry ? <Badge tone="brand">{company.industry}</Badge> : null}
            </div>
            <h1 className="mt-2 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[34px]">{company.name}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] text-ink-2">
              <span className="inline-flex items-center gap-1.5"><MapPin className="size-4 text-ink-3" aria-hidden />{[company.city, company.country].filter(Boolean).join(", ") || "–"}</span>
              {company.size ? <span className="inline-flex items-center gap-1.5"><Users className="size-4 text-ink-3" aria-hidden />{company.size} staff</span> : null}
              {company.ownerName ? (
                <span className="inline-flex items-center gap-1.5">
                  <Avatar name={company.ownerName} size="sm" /> {company.ownerName}
                  {company.ownerId === user.ownerId ? <Badge tone="accent">You</Badge> : null}
                </span>
              ) : null}
            </p>
          </div>
        </div>
      </section>

      <KpiGrid>
        <StatTile label="Closed won, all time" value={company.wonAmount} format="aed" icon={<Trophy aria-hidden />} hint={`${formatNumber(company.wonCount)} deals${company.lastWonDate ? ` · last ${formatDate(company.lastWonDate)}` : ""}`} />
        <StatTile label="Open pipeline" value={company.openAmount} format="aed" icon={<CircleDollarSign aria-hidden />} hint={`${formatNumber(company.openCount)} open deals`} />
        <StatTile label="Win rate" value={closed ? Math.round((company.wonCount / closed) * 10000) / 10000 : null} format="percent" icon={<Percent aria-hidden />} hint={`${formatNumber(company.wonCount)} won / ${formatNumber(closed)} closed`} />
        <StatTile label="Deals" value={company.dealCount} format="number" icon={<Building2 aria-hidden />} hint={company.firstWonDate ? `Customer since ${formatDate(company.firstWonDate)}` : `${formatNumber(company.contactCount)} contacts`} />
      </KpiGrid>

      <Card className="overflow-hidden">
        <CardHeader title="Deal history" subtitle={`${formatNumber(deals.total)} deals, newest first`} />
        <div className="mt-4">
          <Table
            caption={`Deal history for ${company.name}`}
            columns={[
              { key: "dealName", header: "Deal", strong: true, sortable: false },
              { key: "ownerName", header: "Owner", hideBelow: "lg", sortable: false },
              { key: "stage", header: "Stage", sortable: false },
              { key: "createdAt", header: "Opened", format: "date", hideBelow: "md", sortable: false },
              { key: "closeDate", header: "Closed", format: "date", hideBelow: "sm", sortable: false },
              { key: "amount", header: "Amount", format: "aed", sortable: false },
            ]}
            rows={deals.rows.map((d) => ({
              id: d.id,
              dealName: d.dealName,
              ownerName: d.ownerName,
              stage: d.stageLabel,
              createdAt: d.createdAt?.slice(0, 10) ?? null,
              closeDate: d.closeDate,
              amount: d.amount,
              display: {
                dealName: (
                  <Link href={`/sales/deals/${encodeURIComponent(d.id)}`} className="hover:text-brand-ink hover:underline">
                    {d.dealName.includes(" | ") ? d.dealName.split(" | ").slice(1).join(" | ") : d.dealName}
                  </Link>
                ),
                stage: <StageBadge stage={d.stage} label={d.stageLabel} short />,
              },
            }))}
            empty={{ title: "No deals yet" }}
          />
        </div>
        {deals.pageCount > 1 ? (
          <Pager basePath={`/sales/customers/${encodeURIComponent(id)}`} params={flatParams(sp)} page={deals.page} pageCount={deals.pageCount} total={deals.total} pageSize={deals.pageSize} noun="deals" />
        ) : null}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title="People" subtitle={`${formatNumber(people.total)} contacts at ${company.name}${people.total > people.rows.length ? `, latest ${people.rows.length} shown` : ""}`} />
        <div className="mt-4">
          <Table
            caption={`Contacts at ${company.name}`}
            columns={[
              { key: "name", header: "Name", strong: true },
              { key: "jobTitle", header: "Job title", hideBelow: "sm" },
              { key: "email", header: "Email", hideBelow: "md" },
              { key: "leadSource", header: "Source", hideBelow: "lg" },
              { key: "lifecycleStage", header: "Lifecycle" },
            ]}
            rows={people.rows.map((c) => ({
              id: c.id,
              name: c.name,
              jobTitle: c.jobTitle,
              email: c.email,
              leadSource: c.leadSource,
              lifecycleStage: c.lifecycleStage,
              display: {
                email: c.email ? <a href={`mailto:${c.email}`} className="text-brand-ink hover:underline">{c.email}</a> : undefined,
                leadSource: <span className="capitalize">{c.leadSource ?? "–"}</span>,
                lifecycleStage: <Badge tone={c.lifecycleStage === "customer" ? "success" : c.lifecycleStage === "opportunity" ? "accent" : "neutral"}><span className="capitalize">{c.lifecycleStage ?? "–"}</span></Badge>,
              },
            }))}
            empty={{ title: "No contacts recorded" }}
          />
        </div>
      </Card>
    </Stack>
  );
}
