import { ArrowLeft, BarChart3, LockKeyhole, ShieldCheck, Sparkles, Target, Handshake } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "../ui/cn";
import { ThemeToggle } from "../ui/ThemeToggle";
import { Logo } from "./Logo";
import { PalmFrond } from "./Motif";

export type AuthVariant = "ceo" | "sales";

type AuthCardProps = {
  variant: AuthVariant;
  title: ReactNode;
  subtitle?: ReactNode;
  /** The sign-in form. */
  children: ReactNode;
  /** Under the form, e.g. help text. The cross-link to the other door is added automatically. */
  footer?: ReactNode;
};

const COPY = {
  ceo: {
    door: "Executive",
    headline: "The whole of Tamra, in one view.",
    lede: "Finance, operations, pipeline, marketing and people, reconciled from every system and ready to question.",
    points: [
      { Icon: BarChart3, text: "Company-wide finance, ERP, CRM and team figures" },
      { Icon: Sparkles, text: "Ask in plain English, get exact answers from the data" },
      { Icon: ShieldCheck, text: "Restricted to the executive office; every sign-in audited" },
    ],
    other: { href: "/sales/login", label: "Sales team sign-in" },
  },
  sales: {
    door: "Sales team",
    headline: "Your pipeline, sharpened.",
    lede: "Deals, accounts and targets from the CRM, without the noise.",
    points: [
      { Icon: Handshake, text: "Deals, stages and accounts from the CRM" },
      { Icon: Target, text: "Progress against your sales targets" },
      { Icon: LockKeyhole, text: "Sales workspace: CRM data only" },
    ],
    other: { href: "/ceo/login", label: "Executive sign-in" },
  },
} as const;

/**
 * Full-page sign-in layout for the two doors. Both share the structure and type;
 * the CEO door uses the deep palm-green executive panel, the Sales door a warm sand panel with amber.
 */
export function AuthCard({ variant, title, subtitle, children, footer }: AuthCardProps) {
  const c = COPY[variant];
  const exec = variant === "ceo";
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Brand panel */}
      <aside
        className={cn(
          "relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16",
          exec ? "bg-exec text-exec-ink" : "bg-accent-soft text-ink",
        )}
      >
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background: exec
              ? "radial-gradient(80% 60% at 0% 0%, rgba(227,173,87,0.16), transparent 60%), radial-gradient(70% 60% at 100% 100%, rgba(92,192,143,0.14), transparent 65%)"
              : "radial-gradient(80% 60% at 100% 0%, rgba(196,122,26,0.20), transparent 60%), radial-gradient(70% 60% at 0% 100%, rgba(31,94,69,0.10), transparent 65%)",
          }}
        />
        <PalmFrond
          className={cn("absolute -bottom-10 -right-16 h-[560px] w-[560px]", exec ? "text-exec-gold/25" : "text-brand/15")}
        />
        <div className="relative">
          <Link href="/" aria-label="Tamra home" className="inline-block rounded-lg">
            <Logo tone={exec ? "inverse" : "default"} sublabel={c.door} />
          </Link>
        </div>
        <div className="relative max-w-md">
          <p className={cn("text-[12px] font-semibold uppercase tracking-[0.18em]", exec ? "text-exec-gold" : "text-accent-ink")}>
            {c.door} access
          </p>
          <h2 className="mt-4 font-display text-[44px] font-medium leading-[1.05] tracking-[-0.025em] xl:text-[52px]">{c.headline}</h2>
          <p className={cn("mt-5 text-[15.5px] leading-7", exec ? "text-exec-ink-2" : "text-ink-2")}>{c.lede}</p>
          <ul className="mt-8 space-y-3.5">
            {c.points.map(({ Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-[14px]">
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-lg",
                    exec ? "bg-white/[0.08] text-exec-gold" : "bg-surface/70 text-accent-ink ring-1 ring-line",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                </span>
                <span className={cn("pt-1", exec ? "text-exec-ink" : "text-ink")}>{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className={cn("relative text-[12.5px]", exec ? "text-exec-ink-2" : "text-ink-3")}>Tamra Trading LLC · Dubai, UAE</p>
      </aside>

      {/* Form side */}
      <main className="relative flex flex-col bg-canvas">
        <div className="flex items-center justify-between px-5 py-5 sm:px-8">
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-lg text-[13px] font-medium text-ink-3 hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden /> All doors
          </Link>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-12 sm:px-8">
          <div className="w-full max-w-[400px]">
            <div className="lg:hidden">
              <div
                className={cn(
                  "mb-8 overflow-hidden rounded-2xl p-5",
                  exec ? "bg-exec text-exec-ink" : "bg-accent-soft text-ink",
                )}
              >
                <Logo tone={exec ? "inverse" : "default"} sublabel={c.door} />
                <p className={cn("mt-4 font-display text-[22px] leading-tight", exec ? "text-exec-ink" : "text-ink")}>{c.headline}</p>
              </div>
            </div>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold uppercase tracking-[0.12em]",
                exec ? "bg-brand-soft text-brand-ink" : "bg-accent-soft text-accent-ink",
              )}
            >
              <LockKeyhole className="size-3" aria-hidden /> {c.door} door
            </span>
            <h1 className="mt-4 font-display text-[32px] font-medium leading-[1.1] tracking-[-0.02em] text-ink">{title}</h1>
            {subtitle ? <p className="mt-2 text-[14.5px] leading-6 text-ink-2">{subtitle}</p> : null}
            <div className="mt-8 rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-7">{children}</div>
            {footer ? <div className="mt-5 text-[13px] leading-5 text-ink-3">{footer}</div> : null}
            <p className="mt-8 flex items-center gap-1.5 border-t border-line pt-5 text-[13px] text-ink-3">
              Wrong door?
              <Link href={c.other.href} className="font-medium text-brand-ink underline-offset-4 hover:underline">
                {c.other.label}
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
