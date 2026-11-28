import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, KeyRound, LogIn, MessageSquare, ShieldAlert } from "lucide-react";
import type { AuditEventType } from "@/lib/contracts";
import { listUsers, requireUser } from "@/lib/auth";
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  CardHeader,
  Field,
  Input,
  KpiGrid,
  PageHeader,
  Select,
  Stack,
  StatTile,
  Table,
  formatDateTime,
} from "@/components/ui";
import { AUDIT_TYPES, countAuditEvents, queryAuditEvents, type AuditQuery } from "./_lib/query";
import { TYPE_META, describeEvent } from "./_lib/describe";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit log · Tamra" };

type SearchParams = Record<string, string | string[] | undefined>;
const first = (sp: SearchParams, k: string) => {
  const v = sp[k];
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s.trim() : undefined;
};
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PAGE_SIZE = 50;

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
  return s ? `/ceo/audit?${s}` : "/ceo/audit";
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser(["ceo"]);
  const sp = await searchParams;
  const type = AUDIT_TYPES.find((t) => t === first(sp, "type")) as AuditEventType | undefined;
  const from = first(sp, "from");
  const to = first(sp, "to");
  const before = Number(first(sp, "before"));
  const people = await listUsers(user);
  const userId = people.find((p) => p.id === first(sp, "user"))?.id;

  const q: AuditQuery = {
    type,
    userId,
    from: from && ISO_DATE.test(from) ? from : undefined,
    to: to && ISO_DATE.test(to) ? to : undefined,
    beforeId: Number.isInteger(before) && before > 0 ? before : undefined,
    limit: PAGE_SIZE,
  };
  const [{ events, nextBeforeId }, counts] = await Promise.all([queryAuditEvents(user, q), countAuditEvents(user, q)]);
  const nameById = new Map(people.map((p) => [p.id, p.name]));
  const filtered = Boolean(q.type || q.userId || q.from || q.to);
  const total = Object.values(counts).reduce((s, n) => s + n, 0);

  const rows = events.map((e) => {
    const meta = TYPE_META[e.type] ?? { label: e.type, tone: "neutral" as const };
    const who = e.userName ?? (e.userId ? "Removed user" : e.type === "sync" ? "System" : "Unknown");
    const desc = describeEvent(e.type, e.detail, (id) => nameById.get(id) ?? null);
    return {
      id: String(e.id),
      at: e.at,
      type: meta.label,
      user: who,
      detail: desc,
      ip: e.ip ?? "",
      display: {
        type: <Badge tone={meta.tone} dot>{meta.label}</Badge>,
        user: (
          <span className="block min-w-0">
            <span className="block truncate font-medium text-ink">{who}</span>
            {e.userEmail ? <span className="block truncate text-[12px] text-ink-3">{e.userEmail}</span> : null}
          </span>
        ),
        detail: <span className="line-clamp-2 max-w-[48ch] text-ink-2" title={desc}>{desc || "–"}</span>,
        ip: <span className="font-mono text-[12px] text-ink-3">{e.ip ?? "–"}</span>,
      },
    };
  });

  return (
    <Stack>
      <PageHeader
        eyebrow="Admin"
        title="Audit log"
        description="Every sign-in, failed sign-in, chat question, export and user change. Times are shown in Dubai time; date filters use UTC dates."
      />

      <KpiGrid>
        <StatTile label="Sign-ins" value={counts.login ?? 0} format="number" icon={<LogIn aria-hidden />}
          href={hrefWith(sp, { type: "login", before: undefined })} hint={filtered ? "In the filtered period" : "All time"} />
        <StatTile label="Failed sign-ins" value={counts.login_failed ?? 0} format="number" icon={<KeyRound aria-hidden />}
          href={hrefWith(sp, { type: "login_failed", before: undefined })} hint={`${counts.access_denied ?? 0} access denied`} />
        <StatTile label="Chat questions" value={counts.chat_question ?? 0} format="number" icon={<MessageSquare aria-hidden />}
          href={hrefWith(sp, { type: "chat_question", before: undefined })} />
        <StatTile label="Exports" value={counts.export ?? 0} format="number" icon={<Download aria-hidden />}
          href={hrefWith(sp, { type: "export", before: undefined })}
          hint={`${(counts.user_created ?? 0) + (counts.user_updated ?? 0)} user changes`} />
      </KpiGrid>

      <Card>
        <CardHeader
          title="Events"
          subtitle={`${total.toLocaleString("en-US")} event${total === 1 ? "" : "s"}${type ? `, showing ${TYPE_META[type].label.toLowerCase()} only` : ""}. Newest first.`}
          icon={<ShieldAlert aria-hidden />}
        />
        <form method="get" action="/ceo/audit" className="grid gap-3 px-5 pt-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1fr_1fr_auto_auto_auto] lg:items-end">
          <Field label="Event type" htmlFor="audit-type">
            <Select id="audit-type" name="type" defaultValue={type ?? ""} placeholder="All events"
              options={AUDIT_TYPES.map((t) => ({ value: t, label: `${TYPE_META[t].label} (${counts[t] ?? 0})` }))} />
          </Field>
          <Field label="User" htmlFor="audit-user">
            <Select id="audit-user" name="user" defaultValue={userId ?? ""} placeholder="All users"
              options={people.map((p) => ({ value: p.id, label: `${p.name}${p.active ? "" : " (inactive)"}` }))} />
          </Field>
          <Field label="From" htmlFor="audit-from">
            <Input id="audit-from" name="from" type="date" defaultValue={q.from ?? ""} />
          </Field>
          <Field label="To" htmlFor="audit-to">
            <Input id="audit-to" name="to" type="date" defaultValue={q.to ?? ""} />
          </Field>
          <div className="flex gap-2">
            <Button type="submit">Apply</Button>
            {filtered ? <ButtonLink href="/ceo/audit" variant="ghost">Clear</ButtonLink> : null}
          </div>
        </form>
        <div className="mt-4">
          <Table
            caption="Audit events"
            columns={[
              { key: "at", header: "When", format: "datetime", width: "170px" },
              { key: "type", header: "Event" },
              { key: "user", header: "User", hideBelow: "sm" },
              { key: "detail", header: "Detail", sortable: false },
              { key: "ip", header: "IP", hideBelow: "lg", sortable: false },
            ]}
            rows={rows}
            empty={{ title: "No events", description: filtered ? "Nothing matches these filters." : "Nothing has been logged yet." }}
          />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-ink-3 sm:px-6">
          <span>
            {events.length
              ? `${formatDateTime(events[0]!.at)} to ${formatDateTime(events.at(-1)!.at)}`
              : "No events on this page"}
          </span>
          <span className="flex gap-2">
            {q.beforeId ? (
              <Link href={hrefWith(sp, { before: undefined })} className="inline-flex items-center gap-1 font-medium text-brand-ink hover:underline">
                <ChevronLeft className="size-4" aria-hidden /> Newest
              </Link>
            ) : null}
            {nextBeforeId ? (
              <Link href={hrefWith(sp, { before: String(nextBeforeId) })} className="inline-flex items-center gap-1 font-medium text-brand-ink hover:underline">
                Older <ChevronRight className="size-4" aria-hidden />
              </Link>
            ) : null}
          </span>
        </div>
      </Card>
    </Stack>
  );
}
