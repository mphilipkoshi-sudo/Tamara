import { CalendarClock } from "lucide-react";
import { cn } from "./cn";
import { formatDate, formatDateTime } from "./format";

/** "Data as of 26 Nov 2026" badge for the top bar. `syncedAt` (ISO timestamp) shows in the tooltip. */
export function DataAsOf({ asOf, syncedAt, className }: { asOf: string; syncedAt?: string | null; className?: string }) {
  return (
    <span
      title={syncedAt ? `Last synced ${formatDateTime(syncedAt)} (Dubai)` : undefined}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface-2 px-3 text-[12.5px] text-ink-2",
        className,
      )}
    >
      <CalendarClock className="size-3.5 text-brand-ink" aria-hidden />
      <span className="hidden sm:inline">Data as of</span>
      <span className="font-semibold text-ink">{formatDate(asOf)}</span>
    </span>
  );
}
