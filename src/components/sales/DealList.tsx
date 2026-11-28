import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { EmptyState, formatAED, formatAEDCompact, formatDate } from "@/components/ui";
import { StageBadge } from "./StageBadge";

export type DealListItem = {
  id: string;
  dealName: string;
  companyName: string | null;
  ownerName: string | null;
  amount: number;
  stage: string;
  stageLabel: string;
  closeDate: string | null;
  createdAt: string | null;
};

/** Compact clickable deal list for overview cards (company, deal, stage, value). */
export function DealList({ deals, showOwner, dateKind = "created", emptyTitle }: { deals: DealListItem[]; showOwner?: boolean; dateKind?: "created" | "closed"; emptyTitle: string }) {
  if (deals.length === 0) return <EmptyState size="compact" title={emptyTitle} />;
  return (
    <ul className="divide-y divide-line">
      {deals.map((d) => {
        const date = dateKind === "closed" ? d.closeDate : d.createdAt?.slice(0, 10);
        return (
          <li key={d.id}>
            <Link href={`/sales/deals/${encodeURIComponent(d.id)}`} className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-2 sm:px-6">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-medium text-ink group-hover:text-brand-ink">{d.dealName}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-3">
                  <StageBadge stage={d.stage} label={d.stageLabel} short />
                  {showOwner && d.ownerName ? <span className="truncate">{d.ownerName}</span> : null}
                  {date ? <span>{dateKind === "closed" ? "Closed" : "Opened"} {formatDate(date)}</span> : null}
                </p>
              </div>
              <span className="shrink-0 text-right text-[14px] font-semibold tabular text-ink" title={formatAED(d.amount)}>
                {formatAEDCompact(d.amount)}
              </span>
              <ChevronRight className="size-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
