import { Hash, Layers } from "lucide-react";
import Link from "next/link";
import { cn, formatNumber } from "@/components/ui";

export type ChannelLink = { id: string | null; name: string; description?: string | null; count: number; href: string };

/** Vertical list of Teams channels (horizontal scroller on phones). The active one is highlighted. */
export function ChannelNav({ channels, active }: { channels: ChannelLink[]; active: string | null }) {
  return (
    <nav aria-label="Channels" className="scrollbar-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0">
      {channels.map((c) => {
        const on = c.id === active;
        const Icon = c.id ? Hash : Layers;
        return (
          <Link
            key={c.id ?? "all"}
            href={c.href}
            aria-current={on ? "page" : undefined}
            scroll={false}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-[var(--radius-control)] border px-3 py-2 text-[13.5px] transition-colors lg:border-transparent",
              on ? "border-line bg-brand-soft font-semibold text-brand-ink" : "border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink lg:bg-transparent",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
            <span className={cn("rounded-full px-1.5 text-[11.5px] tabular", on ? "bg-surface text-brand-ink" : "bg-surface-3 text-ink-3")}>
              {formatNumber(c.count)}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
