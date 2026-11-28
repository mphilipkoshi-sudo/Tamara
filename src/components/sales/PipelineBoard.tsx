import Link from "next/link";
import { STAGE_SHORT } from "./StageBadge";
import { Badge, cn, formatAED, formatAEDCompact, formatDateShort, formatNumber } from "@/components/ui";

export type BoardDeal = {
  id: string;
  dealName: string;
  companyName: string | null;
  ownerName: string | null;
  amount: number;
  createdAt: string | null;
};

export type BoardColumn = {
  stage: string;
  label: string;
  count: number;
  amount: number;
  deals: BoardDeal[];
};

/** Kanban-style read-only stage board: one column per open stage, biggest deals first. Scrolls sideways on phones. */
export function PipelineBoard({ columns, perColumn, stageHref }: { columns: BoardColumn[]; perColumn: number; stageHref: (stage: string) => string }) {
  const total = columns.reduce((s, c) => s + c.amount, 0);
  return (
    <div className="scrollbar-thin -mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
      <ol className="grid min-w-[1040px] grid-cols-5 gap-3">
        {columns.map((c, i) => {
          const share = total ? c.amount / total : 0;
          return (
            <li key={c.stage} className="flex min-w-0 flex-col rounded-[var(--radius-card)] bg-surface-2 ring-1 ring-inset ring-line">
              <div className="border-b border-line px-3.5 pb-3 pt-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-ink">
                    <span className="grid size-5 shrink-0 place-items-center rounded-md bg-surface text-[11px] tabular text-ink-3 ring-1 ring-inset ring-line">
                      {i + 1}
                    </span>
                    <span className="truncate" title={c.label}>{STAGE_SHORT[c.stage] ?? c.label}</span>
                  </p>
                  <Badge tone="neutral">{formatNumber(c.count)}</Badge>
                </div>
                <p className="mt-2 text-[20px] font-semibold tracking-[-0.02em] text-ink tabular" title={formatAED(c.amount)}>
                  {formatAEDCompact(c.amount)}
                </p>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                  <div className="h-full rounded-full" style={{ width: `${Math.max(share * 100, c.amount ? 2 : 0)}%`, background: `var(--ordinal-${Math.min(5, i + 1)})` }} />
                </div>
              </div>
              <ul className="flex flex-1 flex-col gap-2 p-2.5">
                {c.deals.length === 0 ? <li className="px-2 py-6 text-center text-[12.5px] text-ink-3">No open deals</li> : null}
                {c.deals.slice(0, perColumn).map((d) => (
                  <li key={d.id}>
                    <Link
                      href={`/sales/deals/${encodeURIComponent(d.id)}`}
                      className="group block rounded-xl border border-line bg-surface p-3 shadow-xs transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-card"
                    >
                      <p className="truncate text-[12px] font-medium text-ink-3">{d.companyName ?? "–"}</p>
                      <p className="mt-0.5 line-clamp-2 text-[13px] font-medium leading-5 text-ink group-hover:text-brand-ink">
                        {d.dealName.includes(" | ") ? d.dealName.split(" | ").slice(1).join(" | ") : d.dealName}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2 text-[12px]">
                        <span className="shrink-0 whitespace-nowrap tabular font-semibold text-ink" title={formatAED(d.amount)}>{formatAEDCompact(d.amount)}</span>
                        <span className="min-w-0 truncate text-ink-3">{d.ownerName ?? "–"}</span>
                      </div>
                      {d.createdAt ? <p className="mt-1 text-[11.5px] text-ink-3">Opened {formatDateShort(d.createdAt.slice(0, 10))}</p> : null}
                    </Link>
                  </li>
                ))}
                {c.count > perColumn ? (
                  <li className="mt-auto">
                    <Link
                      href={stageHref(c.stage)}
                      className={cn("block rounded-lg px-2 py-1.5 text-center text-[12.5px] font-medium text-brand-ink hover:bg-surface-3")}
                    >
                      View all {formatNumber(c.count)} →
                    </Link>
                  </li>
                ) : null}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
