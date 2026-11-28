"use client";

import { Maximize2, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";
import { ChatPanel } from "./ChatPanel";

export interface AskLauncherProps {
  /** data_as_of (YYYY-MM-DD), shown in the panel. */
  asOf?: string;
  /** Pass isChatConfigured() from the server; false shows the "not switched on" notice. */
  available?: boolean;
  /** Full-page chat route; the launcher hides itself there. */
  href?: string;
}

/**
 * Floating "Ask Tamra" button + slide-over panel for the CEO layout. Shares the conversation with /ceo/chat
 * (sessionStorage), so a question started here continues on the full page.
 *
 *   // src/app/ceo/(app)/layout.tsx (server)
 *   import { AskLauncher } from "@/components/chat/AskLauncher";
 *   import { isChatConfigured } from "@/lib/chat/config";
 *   <AskLauncher asOf={asOf} available={isChatConfigured()} />   // inside <AppShell>, after {children}
 */
export function AskLauncher({ asOf, available = true, href = "/ceo/chat" }: AskLauncherProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Close when navigating.
  useEffect(() => setOpen(false), [pathname]);

  if (pathname === href || pathname?.startsWith(`${href}/`)) return null;

  return (
    <>
      {open ? (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Ask Tamra"
          className={cn(
            "fixed z-40 flex animate-slide-up flex-col overflow-hidden bg-surface shadow-pop ring-1 ring-line-strong",
            "inset-x-2 bottom-2 top-16 rounded-2xl sm:inset-x-auto sm:bottom-24 sm:right-6 sm:top-auto sm:h-[min(640px,calc(100dvh-8rem))] sm:w-[420px]",
          )}
        >
          <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-exec px-3 text-exec-ink">
            <Sparkles className="size-4 text-exec-gold" aria-hidden />
            <p className="flex-1 font-display text-[15px] font-medium tracking-[-0.01em]">Ask Tamra</p>
            <Link
              href={href}
              className="grid size-8 place-items-center rounded-lg text-exec-ink-2 transition-colors hover:bg-white/10 hover:text-exec-ink"
              title="Open full view"
              aria-label="Open full view"
            >
              <Maximize2 className="size-4" aria-hidden />
            </Link>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="grid size-8 place-items-center rounded-lg text-exec-ink-2 transition-colors hover:bg-white/10 hover:text-exec-ink"
              aria-label="Close"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <ChatPanel variant="compact" asOf={asOf} available={available} />
          </div>
        </div>
      ) : null}

      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "Close Ask Tamra" : "Ask Tamra"}
        className={cn(
          "fixed bottom-5 right-5 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-exec pl-4 pr-5 text-[14px] font-medium text-exec-ink shadow-pop ring-1 ring-exec-line transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] sm:bottom-6 sm:right-6",
          open && "max-sm:hidden",
        )}
      >
        {open ? <X className="size-4 text-exec-gold" aria-hidden /> : <Sparkles className="size-4 text-exec-gold" aria-hidden />}
        <span>{open ? "Close" : "Ask Tamra"}</span>
      </button>
    </>
  );
}
