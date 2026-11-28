import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export type BadgeTone = "neutral" | "brand" | "accent" | "success" | "warning" | "danger" | "info";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-surface-3 text-ink-2",
  brand: "bg-brand-soft text-brand-ink",
  accent: "bg-accent-soft text-accent-ink",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
};

const dots: Record<BadgeTone, string> = {
  neutral: "bg-ink-3",
  brand: "bg-brand",
  accent: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
};

type BadgeProps = {
  tone?: BadgeTone;
  /** Leading dot in the tone colour. */
  dot?: boolean;
  icon?: ReactNode;
  size?: "sm" | "md";
  className?: string;
  children: ReactNode;
};

export function Badge({ tone = "neutral", dot, icon, size = "sm", className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full font-medium",
        size === "sm" ? "h-[22px] px-2 text-[12px]" : "h-7 px-2.5 text-[13px]",
        tones[tone],
        className,
      )}
    >
      {dot ? <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", dots[tone])} /> : null}
      {icon ? <span className="shrink-0 [&>svg]:size-3.5">{icon}</span> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

export type Status = "good" | "warning" | "serious" | "critical" | "info";

const statusMap: Record<Status, { tone: BadgeTone; Icon: typeof Info }> = {
  good: { tone: "success", Icon: CheckCircle2 },
  warning: { tone: "warning", Icon: AlertTriangle },
  serious: { tone: "danger", Icon: AlertTriangle },
  critical: { tone: "danger", Icon: OctagonAlert },
  info: { tone: "info", Icon: Info },
};

/** Status always carries an icon + label, never colour alone. */
export function StatusBadge({ status, children, className }: { status: Status; children: ReactNode; className?: string }) {
  const { tone, Icon } = statusMap[status];
  return (
    <Badge tone={tone} icon={<Icon aria-hidden />} className={className}>
      {children}
    </Badge>
  );
}
