import { Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

type EmptyStateProps = {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  /** "compact" for inside tables and small cards. */
  size?: "default" | "compact";
  className?: string;
};

export function EmptyState({ title, description, icon, action, size = "default", className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        size === "default" ? "gap-3 px-6 py-14" : "gap-2 px-4 py-8",
        className,
      )}
    >
      <span
        className={cn(
          "grid place-items-center rounded-2xl bg-surface-3 text-ink-3 ring-1 ring-inset ring-line",
          size === "default" ? "size-12 [&>svg]:size-5" : "size-9 [&>svg]:size-4",
        )}
      >
        {icon ?? <Inbox aria-hidden />}
      </span>
      <div>
        <p className={cn("font-semibold text-ink", size === "default" ? "text-[15px]" : "text-sm")}>{title}</p>
        {description ? <p className="mx-auto mt-1 max-w-sm text-[13px] leading-5 text-ink-3">{description}</p> : null}
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
