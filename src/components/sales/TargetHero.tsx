import { CalendarDays, Target, Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { Meter, cn, formatAED, formatAEDCompact, formatNumber, formatPercent } from "@/components/ui";

type Props = {
  eyebrow: string;
  actual: number;
  target: number;
  attainment: number | null;
  wonCount: number;
  daysLeft: number;
  rank?: { position: number; of: number } | null;
  footer?: ReactNode;
  className?: string;
};

/** The one headline card on the overview: closed-won this month against target, with the gap and pace. */
export function TargetHero({ eyebrow, actual, target, attainment, wonCount, daysLeft, rank, footer, className }: Props) {
  const gap = Math.max(0, target - actual);
  const hit = target > 0 && actual >= target;
  return (
    <section
      className={cn(
        "tamra-grain relative min-w-0 overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-card sm:p-7",
        className,
      )}
    >
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-accent-soft blur-2xl" />
      <div className="relative">
        <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-accent-ink">
          <Target className="size-3.5" aria-hidden /> {eyebrow}
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-x-4 gap-y-1">
          <p className="whitespace-nowrap text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] text-ink sm:text-[52px]" title={formatAED(actual)}>
            {formatAEDCompact(actual)}
          </p>
          <p className="pb-1.5 text-[14px] text-ink-2">
            closed won of <span className="font-semibold text-ink tabular" title={formatAED(target)}>{formatAEDCompact(target)}</span> target
          </p>
        </div>
        <Meter className="mt-5" value={attainment} label={hit ? "Target reached" : "Attainment"} valueLabel={formatPercent(attainment, 1)} />
        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
          <Fact icon={<Trophy aria-hidden />} label="Deals won" value={formatNumber(wonCount)} />
          <Fact label={hit ? "Over target" : "To close"} value={formatAEDCompact(hit ? actual - target : gap)} title={formatAED(hit ? actual - target : gap)} />
          <Fact icon={<CalendarDays aria-hidden />} label="Days left" value={formatNumber(daysLeft)} />
          {rank ? <Fact label="YTD rank" value={`${rank.position} of ${rank.of}`} /> : <Fact label="Per day" value={daysLeft > 0 && !hit ? formatAEDCompact(gap / daysLeft) : "–"} />}
        </dl>
        {footer ? <div className="mt-4 text-[12.5px] text-ink-3">{footer}</div> : null}
      </div>
    </section>
  );
}

function Fact({ icon, label, value, title }: { icon?: ReactNode; label: string; value: string; title?: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-surface-2 px-3 py-2.5 ring-1 ring-inset ring-line">
      <dt className="flex items-center gap-1.5 truncate text-[12px] text-ink-3 [&>svg]:size-3.5">
        {icon}
        {label}
      </dt>
      <dd className="mt-0.5 truncate text-[16px] font-semibold tabular text-ink" title={title}>
        {value}
      </dd>
    </div>
  );
}
