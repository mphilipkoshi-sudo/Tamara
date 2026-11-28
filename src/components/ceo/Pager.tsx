import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { cn, formatNumber } from "@/components/ui";
import { type SearchParams, withParams } from "./params";

/** Prev / next links for a paged server table. Keeps every other search param. */
export function Pager({
  path,
  params,
  page,
  pageCount,
  total,
  pageSize,
  param = "page",
  noun = "rows",
}: {
  path: string;
  params: SearchParams;
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  param?: string;
  noun?: string;
}) {
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  const link = (p: number) => withParams(path, params, { [param]: p === 1 ? undefined : p });
  const cls = (disabled: boolean) =>
    cn(
      "inline-flex h-8 items-center gap-1 rounded-[var(--radius-control)] border border-line px-2.5 text-[13px] font-medium",
      disabled ? "pointer-events-none text-ink-3 opacity-50" : "text-ink-2 hover:border-line-strong hover:bg-surface-2 hover:text-ink",
    );
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[13px] text-ink-3 tabular">
        {total === 0 ? `No ${noun}` : `${formatNumber(first)}–${formatNumber(last)} of ${formatNumber(total)} ${noun}`}
      </p>
      <div className="flex items-center gap-2">
        <Link href={link(Math.max(1, page - 1))} className={cls(page <= 1)} aria-disabled={page <= 1} scroll={false}>
          <ChevronLeft className="size-4" aria-hidden /> Previous
        </Link>
        <span className="text-[13px] text-ink-3 tabular">
          {formatNumber(Math.min(page, Math.max(pageCount, 1)))} / {formatNumber(Math.max(pageCount, 1))}
        </span>
        <Link href={link(Math.min(pageCount, page + 1))} className={cls(page >= pageCount)} aria-disabled={page >= pageCount} scroll={false}>
          Next <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
    </nav>
  );
}
