"use client";

import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { cn } from "./cn";
import { EmptyState } from "./EmptyState";
import { formatValue, isNumericFormat, type ValueFormat } from "./format";

export type TableColumn = {
  /** Key into each row object. */
  key: string;
  header: string;
  /** Format token for the cell value (serialisable, so server pages can pass it). */
  format?: ValueFormat;
  /** Defaults to "right" for numeric formats, otherwise "left". */
  align?: "left" | "right" | "center";
  /** Default true. */
  sortable?: boolean;
  /** CSS width, e.g. "12rem" or "30%". */
  width?: string;
  /** Hide this column below a breakpoint to keep phones readable. */
  hideBelow?: "sm" | "md" | "lg" | "xl" | "2xl";
  /** Emphasise (semibold ink) – e.g. the name column. */
  strong?: boolean;
};

export type TableRow = {
  /** Stable unique key. */
  id: string;
  /**
   * Optional pre-rendered cells keyed by column key (badges, links). Sorting still uses the raw value.
   * Server components may pass JSX here.
   */
  display?: Record<string, ReactNode>;
  [key: string]: unknown;
};

export type SortState = { key: string; dir: "asc" | "desc" };

type TableProps = {
  columns: TableColumn[];
  rows: TableRow[];
  /** Accessible caption (visually hidden unless captionVisible). */
  caption: string;
  captionVisible?: boolean;
  initialSort?: SortState;
  /** Totals row pinned at the bottom, keyed by column key (raw values, formatted with the column format). */
  totals?: Record<string, unknown>;
  totalsLabel?: string;
  /** Max height before the body scrolls under a sticky header, e.g. 480. Omit to grow freely. */
  maxHeight?: number;
  dense?: boolean;
  empty?: { title: string; description?: string };
  /** Client-only escape hatch for custom cells. Server pages should use `row.display`. */
  renderCell?: (row: TableRow, column: TableColumn) => ReactNode;
  className?: string;
};

const hideCls = { sm: "max-sm:hidden", md: "max-md:hidden", lg: "max-lg:hidden", xl: "max-xl:hidden", "2xl": "max-2xl:hidden" } as const;

function compare(a: unknown, b: unknown): number {
  const na = a === null || a === undefined || a === "";
  const nb = b === null || b === undefined || b === "";
  if (na && nb) return 0;
  if (na) return 1; // empties last
  if (nb) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "en", { numeric: true, sensitivity: "base" });
}

/** Sortable data table: sticky header, numeric columns right-aligned with tabular figures, empty state, totals. */
export function Table({
  columns,
  rows,
  caption,
  captionVisible,
  initialSort,
  totals,
  totalsLabel = "Total",
  maxHeight,
  dense,
  empty,
  renderCell,
  className,
}: TableProps) {
  const [sort, setSort] = useState<SortState | null>(initialSort ?? null);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const copy = [...rows];
    copy.sort((r1, r2) => {
      const c = compare(r1[sort.key], r2[sort.key]);
      // empties stay last in both directions
      const e1 = r1[sort.key] === null || r1[sort.key] === undefined || r1[sort.key] === "";
      const e2 = r2[sort.key] === null || r2[sort.key] === undefined || r2[sort.key] === "";
      if (e1 || e2) return c;
      return sort.dir === "asc" ? c : -c;
    });
    return copy;
  }, [rows, sort]);

  const alignOf = (c: TableColumn) => c.align ?? (isNumericFormat(c.format) ? "right" : "left");

  const toggle = (c: TableColumn) => {
    if (c.sortable === false) return;
    setSort((s) => {
      if (!s || s.key !== c.key) return { key: c.key, dir: isNumericFormat(c.format) ? "desc" : "asc" };
      return { key: c.key, dir: s.dir === "asc" ? "desc" : "asc" };
    });
  };

  const cellPad = dense ? "px-3 py-2" : "px-4 py-3";

  return (
    <div
      className={cn("scrollbar-thin relative w-full overflow-auto rounded-[inherit]", className)}
      style={maxHeight ? { maxHeight } : undefined}
    >
      <table className="w-full border-separate border-spacing-0 text-left text-[13.5px]">
        <caption className={cn(captionVisible ? "px-4 pb-3 text-left text-[13px] text-ink-3" : "sr-only")}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => {
              const align = alignOf(c);
              const active = sort?.key === c.key;
              const sortable = c.sortable !== false;
              return (
                <th
                  key={c.key}
                  scope="col"
                  style={c.width ? { width: c.width } : undefined}
                  aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}
                  className={cn(
                    "sticky top-0 z-10 whitespace-nowrap border-b border-line bg-surface-2/95 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3 backdrop-blur",
                    dense ? "px-3 py-2" : "px-4 py-2.5",
                    align === "right" && "text-right",
                    align === "center" && "text-center",
                    c.hideBelow && hideCls[c.hideBelow],
                  )}
                >
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() => toggle(c)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded uppercase tracking-[0.06em] hover:text-ink",
                        align === "right" && "flex-row-reverse",
                        active && "text-ink",
                      )}
                    >
                      {c.header}
                      {active ? (
                        sort!.dir === "asc" ? (
                          <ArrowUp className="size-3.5" aria-hidden />
                        ) : (
                          <ArrowDown className="size-3.5" aria-hidden />
                        )
                      ) : (
                        <ChevronsUpDown className="size-3.5 opacity-40" aria-hidden />
                      )}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>
                <EmptyState
                  size="compact"
                  title={empty?.title ?? "No records"}
                  description={empty?.description ?? "Nothing matches the current filters."}
                />
              </td>
            </tr>
          ) : (
            sorted.map((row) => (
              <tr key={row.id} className="group">
                {columns.map((c) => {
                  const align = alignOf(c);
                  const custom = renderCell?.(row, c);
                  const content =
                    custom !== undefined && custom !== null
                      ? custom
                      : row.display && c.key in row.display
                        ? row.display[c.key]
                        : formatValue(row[c.key], c.format);
                  return (
                    <td
                      key={c.key}
                      className={cn(
                        cellPad,
                        "border-b border-line align-middle transition-colors group-last:border-b-0 group-hover:bg-surface-2",
                        isNumericFormat(c.format) ? "tabular whitespace-nowrap" : "",
                        align === "right" && "text-right",
                        align === "center" && "text-center",
                        c.strong ? "font-medium text-ink" : "text-ink-2",
                        c.hideBelow && hideCls[c.hideBelow],
                      )}
                    >
                      {content}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
        {totals && sorted.length > 0 ? (
          <tfoot>
            <tr>
              {columns.map((c, i) => {
                const align = alignOf(c);
                const v = totals[c.key];
                return (
                  <td
                    key={c.key}
                    className={cn(
                      cellPad,
                      "sticky bottom-0 border-t border-line-strong bg-surface-2/95 font-semibold text-ink backdrop-blur",
                      isNumericFormat(c.format) && "tabular whitespace-nowrap",
                      align === "right" && "text-right",
                      c.hideBelow && hideCls[c.hideBelow],
                    )}
                  >
                    {i === 0 && v === undefined ? totalsLabel : v === undefined ? "" : formatValue(v, c.format)}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}
