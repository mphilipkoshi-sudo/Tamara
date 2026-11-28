import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { cn, formatNumber } from "@/components/ui";

type PagerProps = {
  basePath: string;
  /** Current search params (page is replaced). */
  params: Record<string, string>;
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  noun?: string;
};

function href(basePath: string, params: Record<string, string>, page: number) {
  const q = new URLSearchParams(params);
  if (page <= 1) q.delete("page");
  else q.set("page", String(page));
  const s = q.toString();
  return s ? `${basePath}?${s}` : basePath;
}

const btn =
  "inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink";

/** Server-side pagination footer: "1–25 of 3,307 deals" with previous / next links that keep the filters. */
export function Pager({ basePath, params, page, pageCount, total, pageSize, noun = "rows" }: PagerProps) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-ink-3 sm:px-6">
      <p className="tabular">
        <span className="font-semibold text-ink">
          {formatNumber(start)}–{formatNumber(end)}
        </span>{" "}
        of {formatNumber(total)} {noun}
      </p>
      <div className="flex items-center gap-2">
        <span className="tabular hidden sm:inline">
          Page {formatNumber(page)} of {formatNumber(pageCount)}
        </span>
        {page > 1 ? (
          <Link className={btn} href={href(basePath, params, page - 1)} rel="prev" scroll={false}>
            <ChevronLeft className="size-4" aria-hidden /> Previous
          </Link>
        ) : (
          <span className={cn(btn, "pointer-events-none opacity-40")} aria-disabled>
            <ChevronLeft className="size-4" aria-hidden /> Previous
          </span>
        )}
        {page < pageCount ? (
          <Link className={btn} href={href(basePath, params, page + 1)} rel="next" scroll={false}>
            Next <ChevronRight className="size-4" aria-hidden />
          </Link>
        ) : (
          <span className={cn(btn, "pointer-events-none opacity-40")} aria-disabled>
            Next <ChevronRight className="size-4" aria-hidden />
          </span>
        )}
      </div>
    </nav>
  );
}
