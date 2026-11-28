import { ChartGrid, ChartSkeleton, KpiGrid, Skeleton, Stack, StatTileSkeleton, TableSkeleton } from "@/components/ui";

export default function Loading() {
  return (
    <Stack aria-busy="true" aria-label="Loading">
      <div className="space-y-3 pb-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-9 w-72 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <KpiGrid>
        {Array.from({ length: 4 }, (_, i) => (
          <StatTileSkeleton key={i} />
        ))}
      </KpiGrid>
      <ChartGrid layout="2-1">
        <ChartSkeleton height={280} />
        <ChartSkeleton height={280} />
      </ChartGrid>
      <TableSkeleton rows={6} />
    </Stack>
  );
}
