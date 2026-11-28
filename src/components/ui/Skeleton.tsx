import { cn } from "./cn";

/** Placeholder block for first load only. On refetch, keep the old render dimmed instead (see DESIGN.md). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-shimmer rounded-lg bg-surface-3", className)} />;
}

export function StatTileSkeleton() {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-card" aria-busy>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-4 h-8 w-36" />
      <Skeleton className="mt-3 h-4 w-28" />
    </div>
  );
}

export function ChartSkeleton({ height = 280 }: { height?: number }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-6 shadow-card" aria-busy>
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-2 h-3 w-56" />
      <div style={{ height }} className="mt-4 flex items-end gap-3">
        {[40, 65, 50, 80, 60, 90, 70, 55].map((h, i) => (
          <div key={i} className="flex-1" style={{ height: `${h}%` }}>
            <Skeleton className="h-full w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-card" aria-busy>
      <Skeleton className="h-4 w-40" />
      <div className="mt-5 space-y-3">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    </div>
  );
}
