import Link from "next/link";
import { cn } from "@/components/ui";

/** Two-option segmented link control: all messages / important only. */
export function ImportanceToggle({ allHref, importantHref, active }: { allHref: string; importantHref: string; active: "all" | "important" }) {
  const item = (on: boolean) =>
    cn("rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors", on ? "bg-surface text-ink shadow-xs" : "text-ink-3 hover:text-ink");
  return (
    <div className="inline-flex rounded-lg bg-surface-3 p-0.5" role="group" aria-label="Message filter">
      <Link href={allHref} className={item(active === "all")} aria-current={active === "all" ? "true" : undefined} scroll={false}>
        All messages
      </Link>
      <Link href={importantHref} className={item(active === "important")} aria-current={active === "important" ? "true" : undefined} scroll={false}>
        Important
      </Link>
    </div>
  );
}
