import { BellRing } from "lucide-react";
import type { SessionUser } from "@/lib/contracts";
import { getAlertReport, type AlertSeverity } from "@/lib/alerts";
import { ButtonLink, Card, CardHeader, EmptyState, StatusBadge } from "@/components/ui";
import { AlertItem } from "./AlertItem";
import { SEVERITY_LABEL, SEVERITY_STATUS } from "./alert-visuals";

type AlertsPreviewProps = {
  /** The signed-in user. Alerts are role-filtered on the server: sales users only see pipeline and targets. */
  user: SessionUser;
  /** How many alerts to list (most severe, largest amount first). Default 5. */
  limit?: number;
  /** "View all" link. Default: /ceo/alerts for the CEO, none for sales. */
  viewAllHref?: string | null;
  /** Restrict CRM/targets alerts to one account manager (e.g. the signed-in account manager's ownerId). */
  ownerId?: string | null;
  title?: string;
  className?: string;
};

/** Compact alerts card for the CEO and Sales overviews. Async server component. */
export async function AlertsPreview({ user, limit = 5, viewAllHref, ownerId, title = "Needs attention", className }: AlertsPreviewProps) {
  const report = await getAlertReport(user, { ownerId: ownerId ?? undefined });
  const href = viewAllHref === undefined ? (user.role === "ceo" ? "/ceo/alerts" : null) : viewAllHref;
  // Hide the receivables roll-up from the short list: the per-customer rows carry the detail.
  const list = report.alerts.filter((a) => a.id !== "receivables:total").slice(0, limit);
  const more = report.counts.total - list.length;
  const sev: AlertSeverity[] = ["critical", "warning", "info"];

  return (
    <Card className={className}>
      <CardHeader
        title={title}
        icon={<BellRing aria-hidden />}
        subtitle={
          report.counts.total
            ? `${report.counts.total.toLocaleString("en-US")} open alert${report.counts.total === 1 ? "" : "s"} as of the latest data`
            : "No open alerts"
        }
        action={
          href ? (
            <ButtonLink href={href} size="sm" variant="ghost">
              View all
            </ButtonLink>
          ) : null
        }
      />
      {report.counts.total ? (
        <div className="flex flex-wrap gap-2 px-5 pt-3 sm:px-6">
          {sev.map((s) =>
            report.counts.bySeverity[s] ? (
              <StatusBadge key={s} status={SEVERITY_STATUS[s]}>
                {report.counts.bySeverity[s]} {SEVERITY_LABEL[s].toLowerCase()}
              </StatusBadge>
            ) : null,
          )}
        </div>
      ) : null}
      <div className="px-2 pb-3 pt-2 sm:px-3">
        {list.length ? (
          <ul className="divide-y divide-line">
            {list.map((a) => (
              <li key={a.id}>
                <AlertItem alert={a} compact />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState size="compact" title="All clear" description="Nothing needs your attention right now." />
        )}
        {more > 0 && !href ? (
          <p className="px-3 pt-2 text-[12.5px] text-ink-3">
            and {more.toLocaleString("en-US")} more
          </p>
        ) : null}
        {report.failed.length ? (
          <p className="px-3 pt-2 text-[12.5px] text-warning">Some alert sources could not be checked: {report.failed.join(", ")}.</p>
        ) : null}
      </div>
    </Card>
  );
}
