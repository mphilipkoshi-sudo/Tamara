import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

type CardProps = ComponentProps<"section"> & {
  /** "flat" drops the shadow (for nested cards); "sunken" is a recessed panel. */
  tone?: "default" | "flat" | "sunken";
  padded?: boolean;
};

/** The base container. Use CardHeader + content inside, or `padded` for simple content. */
export function Card({ tone = "default", padded = false, className, ...rest }: CardProps) {
  return (
    <section
      className={cn(
        "relative min-w-0 rounded-[var(--radius-card)]",
        tone === "default" && "border border-line bg-surface shadow-card",
        tone === "flat" && "border border-line bg-surface",
        tone === "sunken" && "bg-surface-2 ring-1 ring-inset ring-line",
        padded && "p-5 sm:p-6",
        className,
      )}
      {...rest}
    />
  );
}

type CardHeaderProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Right-aligned controls (buttons, a Select, an export link). */
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
};

export function CardHeader({ title, subtitle, action, icon, className }: CardHeaderProps) {
  return (
    <header className={cn("flex items-start justify-between gap-4 px-5 pt-5 sm:px-6 sm:pt-6", className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon ? (
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink [&>svg]:size-4">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-[13px] leading-5 text-ink-3">{subtitle}</p> : null}
        </div>
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </header>
  );
}

export function CardBody({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("px-5 py-5 sm:px-6", className)} {...rest} />;
}

export function CardFooter({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-ink-3 sm:px-6", className)}
      {...rest}
    />
  );
}
