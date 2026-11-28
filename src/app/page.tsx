import { ArrowUpRight, Handshake, Landmark, LockKeyhole, Boxes, Megaphone, Sparkles, Target, Users, Building2 } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/shell/Logo";
import { PalmFrond } from "@/components/shell/Motif";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export default function Home() {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-canvas">
      {/* atmosphere */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 50% at 85% 0%, color-mix(in oklab, var(--accent) 14%, transparent), transparent 70%), radial-gradient(50% 45% at 0% 100%, color-mix(in oklab, var(--brand) 12%, transparent), transparent 70%)",
        }}
      />
      <PalmFrond className="absolute -right-24 -top-24 hidden h-[620px] w-[620px] text-brand/[0.09] md:block" />

      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
        <Logo sublabel="Trading LLC" />
        <ThemeToggle />
      </header>

      <main className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 pb-12 pt-6 sm:px-8 sm:pb-16">
        <div className="max-w-3xl animate-slide-up">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1 text-[12px] font-medium text-ink-2 backdrop-blur">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden />
            Office furniture trading · Dubai, UAE
          </p>
          <h1 className="mt-6 font-display text-[44px] font-medium leading-[1.02] tracking-[-0.03em] text-ink sm:text-[64px] lg:text-[76px]">
            Every figure that runs Tamra,{" "}
            <span className="italic text-brand-ink" style={{ fontVariationSettings: '"SOFT" 100' }}>
              in one place.
            </span>
          </h1>
          <p className="mt-6 max-w-xl text-[16px] leading-7 text-ink-2 sm:text-[17px]">
            One dashboard over the CRM, ERP, finance, marketing and team systems, with a separate, restricted door for
            each audience. Choose yours to sign in.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:mt-16">
          {/* Executive door */}
          <Link
            href="/ceo/login"
            className="group relative flex min-h-[320px] flex-col overflow-hidden rounded-[28px] bg-exec p-7 text-exec-ink shadow-pop transition-transform duration-300 hover:-translate-y-1 sm:p-9"
          >
            <div
              aria-hidden
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(90% 70% at 100% 0%, rgba(227,173,87,0.22), transparent 60%), radial-gradient(70% 60% at 0% 100%, rgba(92,192,143,0.16), transparent 65%)",
              }}
            />
            <PalmFrond className="absolute -bottom-16 -right-10 h-[340px] w-[340px] text-exec-gold/20 transition-transform duration-500 group-hover:rotate-[-4deg]" />
            <div className="relative flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-2.5 py-1 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-exec-gold">
                <LockKeyhole className="size-3" aria-hidden /> Restricted
              </span>
              <span className="grid size-11 place-items-center rounded-full bg-white/[0.08] transition-colors group-hover:bg-exec-gold group-hover:text-[#1c1915]">
                <ArrowUpRight className="size-5" aria-hidden />
              </span>
            </div>
            <div className="relative mt-auto pt-10">
              <p className="text-[13px] font-medium text-exec-ink-2">For the CEO</p>
              <h2 className="mt-1 font-display text-[36px] font-medium leading-none tracking-[-0.02em] sm:text-[42px]">Executive</h2>
              <p className="mt-3 max-w-sm text-[14.5px] leading-6 text-exec-ink-2">
                The full company picture, alerts and the audit trail, plus a chat that answers with exact figures.
              </p>
              <ul className="mt-6 flex flex-wrap gap-2" aria-label="Included">
                {[
                  { Icon: Landmark, t: "Finance" },
                  { Icon: Boxes, t: "ERP" },
                  { Icon: Handshake, t: "CRM" },
                  { Icon: Megaphone, t: "Marketing" },
                  { Icon: Users, t: "Teams" },
                  { Icon: Sparkles, t: "Ask Tamra" },
                ].map(({ Icon, t }) => (
                  <li
                    key={t}
                    className="inline-flex items-center gap-1.5 rounded-full border border-exec-line bg-white/[0.04] px-2.5 py-1 text-[12.5px] text-exec-ink"
                  >
                    <Icon className="size-3.5 text-exec-gold" aria-hidden />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </Link>

          {/* Sales door */}
          <Link
            href="/sales/login"
            className="group relative flex min-h-[320px] flex-col overflow-hidden rounded-[28px] border border-line bg-surface p-7 text-ink shadow-card transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-pop sm:p-9"
          >
            <div
              aria-hidden
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(90% 70% at 100% 0%, color-mix(in oklab, var(--accent) 16%, transparent), transparent 60%)",
              }}
            />
            <div className="relative flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-accent-ink">
                <LockKeyhole className="size-3" aria-hidden /> Sales team
              </span>
              <span className="grid size-11 place-items-center rounded-full bg-surface-3 text-ink transition-colors group-hover:bg-accent group-hover:text-on-accent">
                <ArrowUpRight className="size-5" aria-hidden />
              </span>
            </div>
            <div className="relative mt-auto pt-10">
              <p className="text-[13px] font-medium text-ink-3">For account managers and the Head of Sales</p>
              <h2 className="mt-1 font-display text-[36px] font-medium leading-none tracking-[-0.02em] sm:text-[42px]">Sales</h2>
              <p className="mt-3 max-w-sm text-[14.5px] leading-6 text-ink-2">
                Pipeline, deals and accounts from the CRM, and how the team is tracking against target.
              </p>
              <ul className="mt-6 flex flex-wrap gap-2" aria-label="Included">
                {[
                  { Icon: Handshake, t: "Pipeline" },
                  { Icon: Building2, t: "Accounts" },
                  { Icon: Target, t: "Targets" },
                ].map(({ Icon, t }) => (
                  <li key={t} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[12.5px] text-ink-2">
                    <Icon className="size-3.5 text-accent-ink" aria-hidden />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </Link>
        </div>
      </main>

      <footer className="relative mx-auto flex w-full max-w-6xl flex-col gap-2 px-5 pb-8 text-[12.5px] text-ink-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p>Private system. Sign-ins and data access are logged.</p>
        <p>© {new Date().getUTCFullYear()} Tamra Trading LLC</p>
      </footer>
    </div>
  );
}
