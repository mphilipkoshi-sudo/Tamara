import type { ReactNode } from "react";
import { cn } from "./cn";

type PageHeaderProps = {
  title: ReactNode;
  /** Small uppercase label above the title, e.g. "Finance". */
  eyebrow?: ReactNode;
  description?: ReactNode;
  /** Right side: filters, export buttons. Wraps under the title on mobile. */
  actions?: ReactNode;
  className?: string;
};

export function PageHeader({ title, eyebrow, description, actions, className }: PageHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-4 pb-6 sm:pb-8 lg:flex-row lg:items-end lg:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-accent-ink">{eyebrow}</p>
        ) : null}
        <h1 className="font-display text-[30px] font-medium leading-[1.1] tracking-[-0.02em] text-ink sm:text-[36px]">
          {title}
        </h1>
        {description ? <p className="mt-2 max-w-2xl text-[14.5px] leading-6 text-ink-2">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Heading for a section within a page (above a grid of cards or a table). */
export function SectionHeader({ title, description, actions, className }: Omit<PageHeaderProps, "eyebrow">) {
  return (
    <div className={cn("mb-4 flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-ink">{title}</h2>
        {description ? <p className="mt-0.5 text-[13px] text-ink-3">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
