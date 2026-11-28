import { cn } from "../ui/cn";

/** Tamra mark: a ripe date on a palm-green tile. */
export function LogoMark({ className, tone = "brand" }: { className?: string; tone?: "brand" | "light" }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9 shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id="tamra-date" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#e9b25e" />
          <stop offset="0.55" stopColor="#c47a1a" />
          <stop offset="1" stopColor="#7c3f12" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={tone === "light" ? "rgba(255,255,255,0.08)" : "#173f30"} />
      <rect x="0.5" y="0.5" width="39" height="39" rx="10.5" fill="none" stroke="rgba(255,255,255,0.12)" />
      {/* frond */}
      <path d="M20 12.5c-1.2-3.2-3.6-5-6.6-5.4 1.6 2.4 3.6 4 6.6 5.4Z" fill="#5cc08f" />
      <path d="M20.4 12.5c1.4-3 3.8-4.6 6.8-4.8-1.7 2.3-3.8 3.7-6.8 4.8Z" fill="#3e9e72" />
      {/* date */}
      <ellipse cx="20" cy="22.5" rx="6.6" ry="10" fill="url(#tamra-date)" />
      <path d="M17.2 16.4c-1.1 1.8-1.4 4.6-.8 7" stroke="rgba(255,240,215,0.55)" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Mark + "Tamra" wordmark. */
export function Logo({ className, sublabel, tone = "default" }: { className?: string; sublabel?: string; tone?: "default" | "inverse" }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark tone={tone === "inverse" ? "light" : "brand"} />
      <span className="flex flex-col leading-none">
        <span className={cn("font-display text-[21px] font-semibold tracking-[-0.02em]", tone === "inverse" ? "text-exec-ink" : "text-ink")}>
          Tamra
        </span>
        {sublabel ? (
          <span
            className={cn(
              "mt-1 text-[10.5px] font-semibold uppercase tracking-[0.16em]",
              tone === "inverse" ? "text-exec-gold" : "text-accent-ink",
            )}
          >
            {sublabel}
          </span>
        ) : null}
      </span>
    </span>
  );
}
