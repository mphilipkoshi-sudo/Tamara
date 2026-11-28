import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CATEGORY_META, type Alert } from "@/lib/alerts/rules";
import { Badge, StatusBadge, cn, formatAED, formatDate } from "@/components/ui";
import { CATEGORY_ICON, SEVERITY_LABEL, SEVERITY_RAIL, SEVERITY_STATUS } from "./alert-visuals";

/** One alert row: severity rail, category icon, title + detail, amount, link. Server component. */
export function AlertItem({ alert, compact = false }: { alert: Alert; compact?: boolean }) {
  const Icon = CATEGORY_ICON[alert.category];
  const body = (
    <>
      <span aria-hidden className={cn("absolute inset-y-3 left-0 w-[3px] rounded-r-full", SEVERITY_RAIL[alert.severity])} />
      <span
        aria-hidden
        className={cn(
          "grid shrink-0 place-items-center rounded-lg bg-surface-3 text-ink-2",
          compact ? "size-8 [&>svg]:size-4" : "size-9 [&>svg]:size-[18px]",
        )}
      >
        <Icon />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <StatusBadge status={SEVERITY_STATUS[alert.severity]}>{SEVERITY_LABEL[alert.severity]}</StatusBadge>
          {!compact ? <Badge tone="neutral">{CATEGORY_META[alert.category].label}</Badge> : null}
          {alert.date && !compact ? <span className="text-[12px] text-ink-3">{formatDate(alert.date)}</span> : null}
        </span>
        <span className={cn("mt-1 block font-medium text-ink", compact ? "text-[13.5px] leading-5" : "text-[14.5px] leading-5")}>
          {alert.title}
        </span>
        <span className={cn("mt-0.5 text-ink-3", compact ? "line-clamp-2 text-[12.5px] leading-[18px]" : "block text-[13px] leading-5")}>
          {alert.detail}
        </span>
        {alert.amount != null ? (
          <span className="tabular mt-1 block text-[13px] font-semibold text-ink sm:hidden">{formatAED(alert.amount)}</span>
        ) : null}
      </span>
      <span className="hidden shrink-0 flex-col items-end gap-1 self-center pl-2 sm:flex">
        {alert.amount != null ? (
          <span className="tabular whitespace-nowrap text-[13.5px] font-semibold text-ink">{formatAED(alert.amount)}</span>
        ) : null}
        {alert.link ? <ChevronRight className="size-4 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden /> : null}
      </span>
    </>
  );
  const cls = cn(
    "group relative flex items-start gap-3 rounded-xl pl-4 pr-3 transition-colors",
    compact ? "py-2.5" : "py-3.5",
    alert.link && "hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
  );
  return alert.link ? (
    <Link href={alert.link} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
