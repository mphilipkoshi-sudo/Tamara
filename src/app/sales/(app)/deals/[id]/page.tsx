import { ArrowLeft, Building2, CalendarCheck, CalendarPlus, Hash, Mail, Megaphone, UserRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Avatar, Badge, ButtonLink, Card, CardHeader, ChartGrid, EmptyState, Stack, Table, formatAED, formatAEDCompact, formatDate, formatNumber, formatPercent } from "@/components/ui";
import { StageBadge } from "@/components/sales/StageBadge";
import { requireUser } from "@/lib/auth";
import { DEAL_STAGES, getDeal, listDeals } from "@/lib/data";
import { getCompanyProfile, getContact } from "../../_lib/queries";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: decodeURIComponent(id) };
}

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <span className="mt-0.5 text-ink-3 [&>svg]:size-4">{icon}</span>
      <dt className="w-28 shrink-0 text-[13px] text-ink-3">{label}</dt>
      <dd className="min-w-0 flex-1 text-[13.5px] font-medium text-ink">{children}</dd>
    </div>
  );
}

const OPEN_STAGES = DEAL_STAGES.filter((s) => s.isOpen);

export default async function DealPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["sales", "ceo"]);
  const { id } = await params;
  const deal = await getDeal(user, decodeURIComponent(id));
  if (!deal) notFound();

  const [contact, company, history] = await Promise.all([
    deal.contactId ? getContact(user, deal.contactId) : Promise.resolve(null),
    deal.companyId ? getCompanyProfile(user, deal.companyId) : Promise.resolve(null),
    deal.companyId ? listDeals(user, { companyId: deal.companyId, sort: "createdAt", dir: "desc", pageSize: 10 }) : Promise.resolve(null),
  ]);
  const stageIdx = OPEN_STAGES.findIndex((s) => s.stage === deal.stage);
  const [account, title] = deal.dealName.includes(" | ") ? deal.dealName.split(" | ") : [deal.companyName, deal.dealName];

  return (
    <Stack>
      <div>
        <Link href="/sales/deals" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> All deals
        </Link>
      </div>

      <section className="tamra-grain relative overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-card sm:p-7">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-brand-soft blur-2xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StageBadge stage={deal.stage} label={deal.stageLabel} />
              <Badge tone="neutral" icon={<Hash aria-hidden />}>{deal.id}</Badge>
            </div>
            <p className="mt-4 text-[13px] font-medium text-ink-3">{account}</p>
            <h1 className="mt-1 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[34px]">{title}</h1>
            {deal.ownerName ? (
              <p className="mt-3 flex items-center gap-2 text-[13.5px] text-ink-2">
                <Avatar name={deal.ownerName} size="sm" /> Owned by <span className="font-semibold text-ink">{deal.ownerName}</span>
                {deal.ownerId === user.ownerId ? <Badge tone="accent">You</Badge> : null}
              </p>
            ) : null}
          </div>
          <div className="shrink-0 lg:text-right">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-3">Deal value</p>
            <p className="mt-1 whitespace-nowrap text-[40px] font-semibold leading-none tracking-[-0.03em] text-ink tabular">{formatAED(deal.amount)}</p>
          </div>
        </div>

        {deal.isOpen ? (
          <ol className="relative mt-7 grid grid-cols-5 gap-1.5" aria-label="Stage progress">
            {OPEN_STAGES.map((s, i) => (
              <li key={s.stage} className="min-w-0">
                <div className={i <= stageIdx ? "h-1.5 rounded-full bg-brand" : "h-1.5 rounded-full bg-surface-3"} />
                <p className={`mt-2 truncate text-[11.5px] max-sm:hidden ${i === stageIdx ? "font-semibold text-ink" : "text-ink-3"}`}>{s.label}</p>
                {i === stageIdx ? <span className="sr-only">(current stage)</span> : null}
              </li>
            ))}
          </ol>
        ) : null}
      </section>

      <ChartGrid layout="3">
        <Card>
          <CardHeader title="Deal" icon={<CalendarCheck aria-hidden />} />
          <dl className="divide-y divide-line px-5 pb-3 pt-2 sm:px-6">
            <Row icon={<CalendarPlus aria-hidden />} label="Opened">{deal.createdAt ? formatDate(deal.createdAt.slice(0, 10)) : "–"}</Row>
            <Row icon={<CalendarCheck aria-hidden />} label="Closed">{deal.closeDate ? formatDate(deal.closeDate) : deal.isOpen ? "Open · no close date set" : "–"}</Row>
            <Row icon={<Megaphone aria-hidden />} label="Campaign">{deal.campaignId ?? "–"}</Row>
            {deal.stage === "closedlost" ? <Row icon={<Hash aria-hidden />} label="Lost reason">{deal.lostReason ?? "Not recorded"}</Row> : null}
          </dl>
        </Card>

        <Card>
          <CardHeader
            title="Company"
            icon={<Building2 aria-hidden />}
            action={company ? <ButtonLink href={`/sales/customers/${encodeURIComponent(company.id)}`} size="sm" variant="ghost">Profile</ButtonLink> : undefined}
          />
          {company ? (
            <dl className="divide-y divide-line px-5 pb-3 pt-2 sm:px-6">
              <Row icon={<Building2 aria-hidden />} label="Name">{company.name}</Row>
              <Row icon={<Hash aria-hidden />} label="Industry">{company.industry ?? "–"}{company.size ? ` · ${company.size} staff` : ""}</Row>
              <Row icon={<Hash aria-hidden />} label="Location">{[company.city, company.country].filter(Boolean).join(", ") || "–"}</Row>
              <Row icon={<Hash aria-hidden />} label="History">
                {formatNumber(company.wonCount)} won ({formatAEDCompact(company.wonAmount)}) of {formatNumber(company.dealCount)} deals ·{" "}
                {formatPercent(company.wonCount + company.lostCount ? company.wonCount / (company.wonCount + company.lostCount) : null, 0)} win rate
              </Row>
            </dl>
          ) : (
            <EmptyState size="compact" title="No company on this deal" />
          )}
        </Card>

        <Card>
          <CardHeader title="Contact" icon={<UserRound aria-hidden />} />
          {contact ? (
            <dl className="divide-y divide-line px-5 pb-3 pt-2 sm:px-6">
              <Row icon={<UserRound aria-hidden />} label="Name">{contact.name}</Row>
              <Row icon={<Hash aria-hidden />} label="Job title">{contact.jobTitle ?? "–"}</Row>
              <Row icon={<Mail aria-hidden />} label="Email">
                {contact.email ? <a className="break-all text-brand-ink hover:underline" href={`mailto:${contact.email}`}>{contact.email}</a> : "–"}
              </Row>
              <Row icon={<Megaphone aria-hidden />} label="Lead source">
                <span className="capitalize">{contact.leadSource ?? "–"}</span>
                {contact.campaignId ? <span className="text-ink-3"> · {contact.campaignId}</span> : null}
              </Row>
              <Row icon={<Hash aria-hidden />} label="Lifecycle"><span className="capitalize">{contact.lifecycleStage ?? "–"}</span></Row>
            </dl>
          ) : (
            <EmptyState size="compact" title="No contact on this deal" />
          )}
        </Card>
      </ChartGrid>

      {history && company ? (
        <Card className="overflow-hidden">
          <CardHeader
            title={`Other deals with ${company.name}`}
            subtitle={`${formatNumber(history.total)} deals in total, newest first`}
            action={<ButtonLink href={`/sales/customers/${encodeURIComponent(company.id)}`} size="sm" variant="ghost">All deals</ButtonLink>}
          />
          <div className="mt-4">
            <Table
              caption={`Deals with ${company.name}`}
              columns={[
                { key: "dealName", header: "Deal", strong: true },
                { key: "stage", header: "Stage" },
                { key: "createdAt", header: "Opened", format: "date", hideBelow: "md" },
                { key: "closeDate", header: "Closed", format: "date", hideBelow: "sm" },
                { key: "amount", header: "Amount", format: "aed" },
              ]}
              rows={history.rows.map((d) => ({
                id: d.id,
                dealName: d.dealName,
                stage: d.stageLabel,
                createdAt: d.createdAt?.slice(0, 10) ?? null,
                closeDate: d.closeDate,
                amount: d.amount,
                display: {
                  dealName:
                    d.id === deal.id ? (
                      <span className="flex items-center gap-2">{d.dealName} <Badge tone="brand">This deal</Badge></span>
                    ) : (
                      <Link href={`/sales/deals/${encodeURIComponent(d.id)}`} className="hover:text-brand-ink hover:underline">{d.dealName}</Link>
                    ),
                  stage: <StageBadge stage={d.stage} label={d.stageLabel} short />,
                },
              }))}
            />
          </div>
        </Card>
      ) : null}
    </Stack>
  );
}
