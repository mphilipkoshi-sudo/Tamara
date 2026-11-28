import { Crown } from "lucide-react";
import { Avatar, Badge, Meter, cn, formatAED, formatAEDCompact, formatPercent } from "@/components/ui";

export type LeaderboardRow = {
  ownerId: string;
  ownerName: string;
  team: string | null;
  currentTarget: number;
  currentActual: number;
  currentAttainment: number | null;
  targetYtd: number;
  actualYtd: number;
  attainmentYtd: number | null;
  targetFullYear: number;
};

type Props = {
  rows: LeaderboardRow[];
  team: Omit<LeaderboardRow, "ownerId" | "ownerName" | "team">;
  /** Owner id of the signed-in account manager (highlighted). */
  highlight?: string | null;
  monthLabel: string;
  year: number;
  /** Compact: fewer columns (overview card). */
  compact?: boolean;
};

const th = "px-3 sm:px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3 whitespace-nowrap";
const td = "px-3 sm:px-4 py-3 align-middle";

/** Ranked by YTD attainment. Exact AED in each cell's title; compact AED on screen. */
export function Leaderboard({ rows, team, highlight, monthLabel, year, compact }: Props) {
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-left text-[13.5px]">
        <caption className="sr-only">
          Sales leaderboard: {monthLabel} and {year} year to date, target against closed-won actual, ranked by year-to-date attainment
        </caption>
        <thead className="bg-surface-2">
          <tr>
            <th scope="col" className={cn(th, "w-10 border-b border-line", compact && "max-sm:hidden")}>#</th>
            <th scope="col" className={cn(th, "border-b border-line")}>Account manager</th>
            <th scope="col" className={cn(th, "border-b border-line text-right", compact && "max-md:hidden")}>{monthLabel} won</th>
            <th scope="col" className={cn(th, "min-w-[9rem] border-b border-line", compact && "max-sm:hidden")}>{monthLabel} vs target</th>
            {!compact ? <th scope="col" className={cn(th, "border-b border-line text-right max-lg:hidden")}>YTD target</th> : null}
            <th scope="col" className={cn(th, "border-b border-line text-right", compact && "max-md:hidden")}>YTD won</th>
            <th scope="col" className={cn(th, "min-w-[8rem] border-b border-line")}>YTD attainment</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const me = highlight && r.ownerId === highlight;
            return (
              <tr key={r.ownerId} className={cn("transition-colors", me ? "bg-accent-soft/70" : "hover:bg-surface-2")} aria-current={me ? "true" : undefined}>
                <td className={cn(td, "border-b border-line tabular text-ink-3", me && "shadow-[inset_3px_0_0_var(--accent)]", compact && "max-sm:hidden")}>
                  {i === 0 ? <Crown className="size-4 text-accent-ink" aria-label="Rank 1" /> : i + 1}
                </td>
                <td className={cn(td, "border-b border-line")}>
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={r.ownerName} size="sm" />
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 truncate font-semibold text-ink">
                        <span className="truncate">{r.ownerName}</span>
                        {me ? <Badge tone="accent" size="sm">You</Badge> : null}
                      </p>
                      <p className="truncate text-[12px] text-ink-3">{r.team ?? "–"}</p>
                    </div>
                  </div>
                </td>
                <td className={cn(td, "border-b border-line text-right tabular font-medium text-ink", compact && "max-md:hidden")} title={formatAED(r.currentActual)}>
                  {formatAEDCompact(r.currentActual)}
                </td>
                <td className={cn(td, "border-b border-line", compact && "max-sm:hidden")}>
                  <Meter
                    value={r.currentAttainment}
                    size="sm"
                    label={`of ${formatAEDCompact(r.currentTarget)}`}
                    valueLabel={formatPercent(r.currentAttainment, 0)}
                  />
                </td>
                {!compact ? (
                  <td className={cn(td, "border-b border-line text-right tabular text-ink-2 max-lg:hidden")} title={formatAED(r.targetYtd)}>
                    {formatAEDCompact(r.targetYtd)}
                  </td>
                ) : null}
                <td className={cn(td, "border-b border-line text-right tabular font-medium text-ink", compact && "max-md:hidden")} title={formatAED(r.actualYtd)}>
                  {formatAEDCompact(r.actualYtd)}
                </td>
                <td className={cn(td, "border-b border-line")}>
                  <Meter
                    value={r.attainmentYtd}
                    size="sm"
                    label={compact ? `${formatAEDCompact(r.actualYtd)} won` : `of ${formatAEDCompact(r.targetYtd)}`}
                    valueLabel={formatPercent(r.attainmentYtd, 1)}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="bg-surface-2">
          <tr className="font-semibold">
            <td className={cn(td, compact && "max-sm:hidden")} />
            <td className={cn(td, "text-ink")}>Team total</td>
            <td className={cn(td, "text-right tabular text-ink", compact && "max-md:hidden")} title={formatAED(team.currentActual)}>
              {formatAEDCompact(team.currentActual)}
            </td>
            <td className={cn(td, compact && "max-sm:hidden")}>
              <Meter value={team.currentAttainment} size="sm" label={`of ${formatAEDCompact(team.currentTarget)}`} valueLabel={formatPercent(team.currentAttainment, 0)} />
            </td>
            {!compact ? (
              <td className={cn(td, "text-right tabular text-ink max-lg:hidden")} title={formatAED(team.targetYtd)}>
                {formatAEDCompact(team.targetYtd)}
              </td>
            ) : null}
            <td className={cn(td, "text-right tabular text-ink", compact && "max-md:hidden")} title={formatAED(team.actualYtd)}>
              {formatAEDCompact(team.actualYtd)}
            </td>
            <td className={td}>
              <Meter
                value={team.attainmentYtd}
                size="sm"
                label={compact ? `${formatAEDCompact(team.actualYtd)} won` : `of ${formatAEDCompact(team.targetYtd)}`}
                valueLabel={formatPercent(team.attainmentYtd, 1)}
              />
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
