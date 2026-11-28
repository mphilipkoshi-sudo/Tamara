import { cn, formatAED, formatMonthShort, formatPercent } from "@/components/ui";

export type GridCell = { month: string; targetAed: number; actualAed: number; attainment: number | null; monthToDate: boolean };
export type GridRow = { ownerId: string; ownerName: string; cells: GridCell[] };

function tone(a: number | null) {
  if (a === null) return "bg-surface-3 text-ink-3";
  if (a >= 1) return "bg-success-soft text-success";
  if (a >= 0.8) return "bg-warning-soft text-warning";
  return "bg-danger-soft text-danger";
}

/**
 * Owner × month attainment grid. Colour is backed by the printed percentage (never colour alone);
 * >= 100% good, >= 80% warning, else below. The month in progress is marked "MTD".
 */
export function AttainmentGrid({ rows, highlight }: { rows: GridRow[]; highlight?: string | null }) {
  const months = rows[0]?.cells.map((c) => c) ?? [];
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="w-full min-w-[760px] border-separate border-spacing-1 text-[12.5px]">
        <caption className="sr-only">Monthly attainment (closed-won as a share of target) per account manager</caption>
        <thead>
          <tr>
            <th scope="col" className="px-2 py-1 text-left text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">Owner</th>
            {months.map((m) => (
              <th key={m.month} scope="col" className="px-1 py-1 text-center text-[11.5px] font-semibold text-ink-3">
                {formatMonthShort(m.month)}
                {m.monthToDate ? <span className="block text-[10px] font-medium text-accent-ink">MTD</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.ownerId}>
              <th scope="row" className={cn("whitespace-nowrap rounded-lg px-2 py-1 text-left font-medium text-ink", highlight === r.ownerId && "bg-accent-soft")}>
                {r.ownerName}
              </th>
              {r.cells.map((c) => (
                <td
                  key={c.month}
                  title={`${r.ownerName}, ${formatMonthShort(c.month, true)}: ${formatAED(c.actualAed)} of ${formatAED(c.targetAed)}`}
                  className={cn("rounded-lg px-1 py-2 text-center font-semibold tabular", tone(c.attainment), c.monthToDate && "ring-1 ring-inset ring-accent/50")}
                >
                  {formatPercent(c.attainment, 0)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
