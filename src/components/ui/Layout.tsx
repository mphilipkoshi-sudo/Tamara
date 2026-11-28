import type { ComponentProps } from "react";
import { cn } from "./cn";

/** Row of StatTiles: 1 col on phones, 2 on tablets, `cols` (default 4) on desktop. */
export function KpiGrid({ cols = 4, className, ...rest }: ComponentProps<"div"> & { cols?: 2 | 3 | 4 | 5 }) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2",
        cols === 3 && "lg:grid-cols-3",
        cols === 4 && "xl:grid-cols-4",
        cols === 5 && "lg:grid-cols-3 xl:grid-cols-5",
        className,
      )}
      {...rest}
    />
  );
}

/** Grid of chart cards. "2" = two equal columns; "2-1" = wide + narrow (e.g. trend + donut). */
export function ChartGrid({ layout = "2", className, ...rest }: ComponentProps<"div"> & { layout?: "1" | "2" | "3" | "2-1" | "1-2" }) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4",
        layout === "2" && "lg:grid-cols-2",
        layout === "3" && "md:grid-cols-2 xl:grid-cols-3",
        layout === "2-1" && "lg:grid-cols-3 [&>*:first-child]:lg:col-span-2",
        layout === "1-2" && "lg:grid-cols-3 [&>*:last-child]:lg:col-span-2",
        className,
      )}
      {...rest}
    />
  );
}

/** Vertical rhythm between page sections. */
export function Stack({ gap = "lg", className, ...rest }: ComponentProps<"div"> & { gap?: "sm" | "md" | "lg" }) {
  return <div className={cn("flex flex-col", gap === "sm" && "gap-3", gap === "md" && "gap-5", gap === "lg" && "gap-8", className)} {...rest} />;
}

/** Horizontal filter row: sits above everything it scopes (one row, left aligned, wraps on mobile). */
export function FilterBar({ className, ...rest }: ComponentProps<"div">) {
  return <div role="group" aria-label="Filters" className={cn("flex flex-wrap items-center gap-2", className)} {...rest} />;
}
