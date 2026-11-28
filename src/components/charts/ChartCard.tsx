"use client";

import { BarChart3, Table2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Card, CardHeader } from "../ui/Card";
import { cn } from "../ui/cn";
import { Table, type TableColumn, type TableRow } from "../ui/Table";

type ChartCardProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Extra header controls (left of the table toggle). */
  action?: ReactNode;
  /** The chart. */
  children: ReactNode;
  /** When given, a Chart/Table toggle shows the same numbers as a table (accessible, exact). */
  table?: { columns: TableColumn[]; rows: TableRow[]; totals?: Record<string, unknown> };
  /** Dim while a refetch is in flight (keep the old render, no skeleton flash). */
  pending?: boolean;
  footer?: ReactNode;
  className?: string;
};

export function ChartCard({ title, subtitle, action, children, table, pending, footer, className }: ChartCardProps) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={
          action || table ? (
            <>
              {action}
              {table ? (
                <div className="inline-flex rounded-lg bg-surface-3 p-0.5" role="group" aria-label="View">
                  {(["chart", "table"] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={view === v}
                      aria-label={v === "chart" ? "Chart view" : "Table view"}
                      onClick={() => setView(v)}
                      className={cn(
                        "grid size-7 place-items-center rounded-md transition-colors",
                        view === v ? "bg-surface text-ink shadow-xs" : "text-ink-3 hover:text-ink",
                      )}
                    >
                      {v === "chart" ? <BarChart3 className="size-3.5" aria-hidden /> : <Table2 className="size-3.5" aria-hidden />}
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          ) : undefined
        }
      />
      <div className={cn("flex-1 px-5 pb-5 pt-4 transition-opacity sm:px-6 sm:pb-6", pending && "opacity-50")}>
        {view === "table" && table ? (
          <Table caption={typeof title === "string" ? title : "Chart data"} columns={table.columns} rows={table.rows} totals={table.totals} dense maxHeight={360} />
        ) : (
          children
        )}
      </div>
      {footer ? <div className="border-t border-line px-5 py-3 text-[12.5px] text-ink-3 sm:px-6">{footer}</div> : null}
    </Card>
  );
}
