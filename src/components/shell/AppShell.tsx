"use client";

import { LogOut, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Avatar } from "../ui/Avatar";
import { cn } from "../ui/cn";
import { ThemeToggle } from "../ui/ThemeToggle";
import { NAV_ICONS, type NavIconName } from "./icons";
import { Logo } from "./Logo";

export type Portal = "ceo" | "sales";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIconName;
  /** Group heading this item sits under (items keep their order; a new heading starts when it changes). */
  section?: string;
  /** Small count/label on the right, e.g. number of open alerts. */
  badge?: string | number;
  /** Active only on an exact path match (use for the portal home, e.g. "/ceo"). */
  exact?: boolean;
};

export type ShellUser = { name: string; role: string; email?: string };

type AppShellProps = {
  portal: Portal;
  nav: NavItem[];
  user: ShellUser;
  /** Top-bar slot for <DataAsOf/>. */
  dataAsOf?: ReactNode;
  /** Extra top-bar controls (e.g. "Preview sales portal" link, export). */
  topBarActions?: ReactNode;
  /** Logout endpoint; the shell posts a form to it. */
  logoutAction?: string;
  children: ReactNode;
};

const PORTAL_LABEL: Record<Portal, string> = { ceo: "Executive", sales: "Sales" };

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(item.href + "/");
}

/**
 * The authenticated app frame: sidebar (desktop) / drawer (mobile), sticky top bar, content area.
 * CEO portal uses the deep palm-green executive rail; Sales uses a light ivory rail with amber accents.
 */
export function AppShell({ portal, nav, user, dataAsOf, topBarActions, logoutAction = "/api/auth/logout", children }: AppShellProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const current = nav.find((n) => isActive(pathname, n));

  return (
    <div className="min-h-dvh bg-canvas">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop"
      >
        Skip to content
      </a>

      {/* Desktop rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] lg:block">
        <Sidebar portal={portal} nav={nav} user={user} pathname={pathname} logoutAction={logoutAction} />
      </aside>

      {/* Mobile drawer */}
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 animate-fade-in bg-overlay backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[min(300px,86vw)] animate-slide-in-left shadow-pop">
            <Sidebar portal={portal} nav={nav} user={user} pathname={pathname} logoutAction={logoutAction} onClose={() => setOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-20 border-b border-line bg-canvas/80 backdrop-blur-xl supports-[backdrop-filter]:bg-canvas/70">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open navigation"
              className="-ml-1 grid size-9 place-items-center rounded-lg text-ink-2 hover:bg-surface-3 hover:text-ink lg:hidden"
            >
              <Menu className="size-5" aria-hidden />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-ink-3">
                <span className="hidden sm:inline">{PORTAL_LABEL[portal]} portal</span>
                {current ? (
                  <>
                    <span className="hidden px-1.5 sm:inline">/</span>
                    <span className="font-medium text-ink">{current.label}</span>
                  </>
                ) : null}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {dataAsOf}
              {topBarActions}
              <div className="hidden sm:block">
                <ThemeToggle />
              </div>
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1440px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

function Sidebar({
  portal,
  nav,
  user,
  pathname,
  logoutAction,
  onClose,
}: {
  portal: Portal;
  nav: NavItem[];
  user: ShellUser;
  pathname: string;
  logoutAction: string;
  onClose?: () => void;
}) {
  const exec = portal === "ceo";
  let lastSection: string | undefined;

  return (
    <div
      className={cn(
        "relative flex h-full flex-col",
        exec ? "bg-exec text-exec-ink" : "border-r border-line bg-surface text-ink",
      )}
    >
      {exec ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{
            background:
              "radial-gradient(120% 60% at 0% 0%, rgba(227,173,87,0.10), transparent 60%), radial-gradient(90% 50% at 100% 100%, rgba(92,192,143,0.10), transparent 60%)",
          }}
        />
      ) : null}
      <div className="relative flex h-16 items-center justify-between px-5">
        <Link href={exec ? "/ceo" : "/sales"} className="rounded-lg" aria-label="Tamra home">
          <Logo tone={exec ? "inverse" : "default"} sublabel={exec ? "Executive" : "Sales"} />
        </Link>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className={cn(
              "grid size-8 place-items-center rounded-lg",
              exec ? "text-exec-ink-2 hover:bg-white/10 hover:text-exec-ink" : "text-ink-3 hover:bg-surface-3 hover:text-ink",
            )}
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>

      <nav aria-label="Main" className="scrollbar-thin relative flex-1 overflow-y-auto px-3 pb-4 pt-3">
        <ul className="space-y-0.5">
          {nav.map((item) => {
            const Icon = NAV_ICONS[item.icon];
            const active = isActive(pathname, item);
            const heading = item.section && item.section !== lastSection ? item.section : null;
            lastSection = item.section;
            return (
              <li key={item.href}>
                {heading ? (
                  <p
                    className={cn(
                      "px-3 pb-1.5 pt-5 text-[10.5px] font-semibold uppercase tracking-[0.16em]",
                      exec ? "text-exec-ink-2/80" : "text-ink-3",
                    )}
                  >
                    {heading}
                  </p>
                ) : null}
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group relative flex h-10 items-center gap-3 rounded-[10px] px-3 text-[13.5px] font-medium transition-colors",
                    exec
                      ? active
                        ? "bg-white/[0.09] text-exec-ink"
                        : "text-exec-ink-2 hover:bg-white/[0.05] hover:text-exec-ink"
                      : active
                        ? "bg-brand-soft text-brand-ink"
                        : "text-ink-2 hover:bg-surface-3 hover:text-ink",
                  )}
                >
                  {active ? (
                    <span
                      aria-hidden
                      className={cn("absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full", exec ? "bg-exec-gold" : "bg-accent")}
                    />
                  ) : null}
                  <Icon className={cn("size-[18px] shrink-0", active && exec && "text-exec-gold")} aria-hidden />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.badge !== undefined && item.badge !== "" && item.badge !== 0 ? (
                    <span
                      className={cn(
                        "tabular rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none",
                        exec ? "bg-exec-gold text-[#1c1915]" : "bg-accent-soft text-accent-ink",
                      )}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className={cn("relative border-t p-3", exec ? "border-exec-line" : "border-line")}>
        <div className="mb-2 flex justify-center sm:hidden">
          <ThemeToggle />
        </div>
        <div className={cn("flex items-center gap-3 rounded-xl p-2", exec ? "bg-white/[0.05]" : "bg-surface-2")}>
          <Avatar name={user.name} size="md" className={exec ? "from-exec-gold to-[#b07a2a] text-[#1c1915] ring-exec" : undefined} />
          <div className="min-w-0 flex-1">
            <p className={cn("truncate text-[13.5px] font-semibold", exec ? "text-exec-ink" : "text-ink")}>{user.name}</p>
            <p className={cn("truncate text-[12px]", exec ? "text-exec-ink-2" : "text-ink-3")}>{user.role}</p>
          </div>
          <form action={logoutAction} method="post">
            <button
              type="submit"
              aria-label="Sign out"
              title="Sign out"
              className={cn(
                "grid size-8 place-items-center rounded-lg transition-colors",
                exec ? "text-exec-ink-2 hover:bg-white/10 hover:text-exec-ink" : "text-ink-3 hover:bg-surface-3 hover:text-ink",
              )}
            >
              <LogOut className="size-4" aria-hidden />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
