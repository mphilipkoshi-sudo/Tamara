"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "./cn";

export type TabItem = { id: string; label: ReactNode; content: ReactNode; badge?: ReactNode };

/** In-page tabs (client state). WAI-ARIA tabs pattern with arrow-key navigation. */
export function Tabs({
  tabs,
  defaultTab,
  variant = "underline",
  className,
}: {
  tabs: TabItem[];
  defaultTab?: string;
  variant?: "underline" | "pill";
  className?: string;
}) {
  const [active, setActive] = useState(defaultTab ?? tabs[0]?.id);
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: KeyboardEvent, i: number) => {
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % tabs.length;
    if (e.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = tabs.length - 1;
    if (next >= 0) {
      e.preventDefault();
      setActive(tabs[next].id);
      refs.current[next]?.focus();
    }
  };

  return (
    <div className={className}>
      <TabStrip variant={variant}>
        {tabs.map((t, i) => {
          const selected = t.id === active;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              id={`${base}-tab-${t.id}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`${base}-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onKeyDown={(e) => onKey(e, i)}
              onClick={() => setActive(t.id)}
              className={tabClass(variant, selected)}
            >
              {t.label}
              {t.badge}
            </button>
          );
        })}
      </TabStrip>
      {tabs.map((t) => (
        <div
          key={t.id}
          id={`${base}-panel-${t.id}`}
          role="tabpanel"
          aria-labelledby={`${base}-tab-${t.id}`}
          hidden={t.id !== active}
          className="pt-5"
        >
          {t.id === active ? t.content : null}
        </div>
      ))}
    </div>
  );
}

export type TabLinkItem = { href: string; label: ReactNode; /** Match nested paths too. Default false (exact). */ prefix?: boolean };

/** Route tabs: each tab is a link; the active one follows the current path. */
export function TabLinks({ items, variant = "underline", className }: { items: TabLinkItem[]; variant?: "underline" | "pill"; className?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Sections" className={className}>
      <TabStrip variant={variant} asNav>
        {items.map((it) => {
          const active = it.prefix ? pathname === it.href || pathname.startsWith(it.href + "/") : pathname === it.href;
          return (
            <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined} className={tabClass(variant, active)}>
              {it.label}
            </Link>
          );
        })}
      </TabStrip>
    </nav>
  );
}

function TabStrip({ variant, asNav, children }: { variant: "underline" | "pill"; asNav?: boolean; children: ReactNode }) {
  return (
    <div
      role={asNav ? undefined : "tablist"}
      className={cn(
        "scrollbar-thin flex max-w-full items-center overflow-x-auto",
        variant === "underline" ? "gap-5 border-b border-line" : "w-fit gap-1 rounded-xl bg-surface-3 p-1",
      )}
    >
      {children}
    </div>
  );
}

function tabClass(variant: "underline" | "pill", active: boolean) {
  return variant === "underline"
    ? cn(
        "-mb-px inline-flex h-10 shrink-0 items-center gap-2 border-b-2 text-[13.5px] font-medium transition-colors",
        active ? "border-brand text-ink" : "border-transparent text-ink-3 hover:text-ink",
      )
    : cn(
        "inline-flex h-8 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition-colors",
        active ? "bg-surface text-ink shadow-xs" : "text-ink-3 hover:text-ink",
      );
}
