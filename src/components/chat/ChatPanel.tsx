"use client";

import {
  AlertTriangle,
  ArrowUp,
  Check,
  Copy,
  Layers,
  Megaphone,
  Package,
  Receipt,
  RotateCcw,
  Square,
  Target,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { LogoMark } from "@/components/shell/Logo";
import { cn } from "@/components/ui/cn";
import { formatDate } from "@/components/ui/format";
import { Markdown } from "./Markdown";
import { DEFAULT_SUGGESTIONS, type Suggestion, type SuggestionIcon } from "./suggestions";
import { LiveSteps, TracePanel, TraceToggle } from "./ToolTrace";
import { useChat, type ChatMessage } from "./useChat";

const ICONS: Record<SuggestionIcon, LucideIcon> = {
  receipt: Receipt,
  target: Target,
  megaphone: Megaphone,
  trend: TrendingUp,
  package: Package,
  layers: Layers,
};

const DOMAIN_TONE: Record<Suggestion["domain"], string> = {
  Finance: "bg-brand-soft text-brand-ink",
  Sales: "bg-accent-soft text-accent-ink",
  Marketing: "bg-info-soft text-info",
  Operations: "bg-surface-3 text-ink-2",
};

export interface ChatPanelProps {
  variant?: "page" | "compact";
  /** data_as_of, shown in the intro and under answers. */
  asOf?: string;
  firstName?: string;
  /** false when the server has no model key; the panel shows a notice and disables the composer. */
  available?: boolean;
  unavailableMessage?: string;
  suggestions?: Suggestion[];
  className?: string;
}

/** The "Ask Tamra" conversation: intro + suggestions, streamed answers with a trace, and the composer. */
export function ChatPanel({
  variant = "page",
  asOf,
  firstName,
  available = true,
  unavailableMessage,
  suggestions = DEFAULT_SUGGESTIONS,
  className,
}: ChatPanelProps) {
  const { messages, busy, hydrated, send, stop, reset, retry } = useChat();
  const compact = variant === "compact";
  const scrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const last = messages[messages.length - 1];
  const serverUnavailable = last?.role === "assistant" && last.error?.code === "unavailable";
  const disabled = !available || serverUnavailable;

  // Follow the answer while it streams, unless the reader scrolled up.
  useEffect(() => {
    const onScroll = () => {
      if (compact) {
        const el = scrollRef.current;
        if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
      } else {
        stick.current = document.documentElement.scrollHeight - window.scrollY - window.innerHeight < 160;
      }
    };
    const target: HTMLElement | Window | null = compact ? scrollRef.current : window;
    target?.addEventListener("scroll", onScroll, { passive: true });
    return () => target?.removeEventListener("scroll", onScroll);
  }, [compact]);

  useEffect(() => {
    if (!stick.current) return;
    if (compact) {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    } else if (messages.length) {
      endRef.current?.scrollIntoView({ block: "end" });
    }
  }, [messages, compact]);

  const ask = useCallback(
    (q: string) => {
      stick.current = true;
      void send(q);
    },
    [send],
  );

  const empty = hydrated && messages.length === 0;

  return (
    <div className={cn("flex min-w-0 flex-col", compact ? "h-full" : "min-h-[calc(100dvh-13rem)]", className)}>
      <div
        ref={scrollRef}
        className={cn("min-w-0 flex-1", compact && "scrollbar-thin overflow-y-auto overscroll-contain px-4 pt-4")}
      >
        {empty ? (
          <Intro
            compact={compact}
            asOf={asOf}
            firstName={firstName}
            suggestions={suggestions}
            onAsk={ask}
            disabled={disabled}
          />
        ) : (
          <ol className={cn("space-y-7", compact ? "pb-4" : "mx-auto max-w-[880px] pb-8")} aria-label="Conversation">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <UserBubble key={m.id} text={m.content} />
              ) : (
                <AssistantMessage
                  key={m.id}
                  m={m}
                  compact={compact}
                  isLast={i === messages.length - 1}
                  onRetry={retry}
                  fallbackAsOf={asOf}
                />
              ),
            )}
          </ol>
        )}
        <div ref={endRef} />
      </div>

      <div
        className={cn(
          "z-10",
          compact
            ? "border-t border-line bg-surface px-3 pb-3 pt-3"
            : "sticky bottom-0 -mx-4 bg-gradient-to-t from-canvas from-70% to-transparent px-4 pb-4 pt-6 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8",
        )}
      >
        <div className={cn(!compact && "mx-auto max-w-[880px]")}>
          {!available ? (
            <UnavailableNotice message={unavailableMessage} compact={compact} />
          ) : null}
          <Composer
            compact={compact}
            busy={busy}
            disabled={disabled}
            onSend={ask}
            onStop={stop}
            onReset={messages.length ? reset : undefined}
          />
          {!compact ? (
            <p className="mt-2 text-center text-[11.5px] text-ink-3">
              Answers are computed from Tamra&apos;s synced records{asOf ? ` as of ${formatDate(asOf)}` : ""}. Check
              &ldquo;How I got this&rdquo; for the exact queries.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Intro({
  compact,
  asOf,
  firstName,
  suggestions,
  onAsk,
  disabled,
}: {
  compact: boolean;
  asOf?: string;
  firstName?: string;
  suggestions: Suggestion[];
  onAsk: (q: string) => void;
  disabled: boolean;
}) {
  if (compact) {
    return (
      <div className="animate-fade-in pb-4">
        <div className="flex items-center gap-3">
          <LogoMark className="size-10" />
          <div>
            <p className="font-display text-[19px] font-medium leading-tight tracking-[-0.01em] text-ink">Ask Tamra</p>
            <p className="text-[12.5px] text-ink-3">Exact answers from your data{asOf ? `, as of ${formatDate(asOf)}` : ""}.</p>
          </div>
        </div>
        <p className="mb-2 mt-5 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-ink-3">Try asking</p>
        <ul className="space-y-1.5">
          {suggestions.slice(0, 4).map((s) => {
            const Icon = ICONS[s.icon];
            return (
              <li key={s.question}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onAsk(s.question)}
                  className="group flex w-full items-center gap-2.5 rounded-xl bg-surface-2 px-3 py-2.5 text-left text-[13.5px] text-ink ring-1 ring-line transition hover:bg-surface-3 hover:ring-line-strong disabled:opacity-50"
                >
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", DOMAIN_TONE[s.domain])}>
                    <Icon className="size-3.5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">{s.question}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <section className="relative mx-auto max-w-[880px] animate-fade-in overflow-hidden rounded-[var(--radius-card)] bg-surface px-6 pb-7 pt-9 shadow-card ring-1 ring-line sm:px-10 sm:pb-9 sm:pt-12">
      {/* soft brand glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 left-1/2 h-64 w-[38rem] -translate-x-1/2 rounded-full bg-brand-soft opacity-80 blur-3xl"
      />
      <div aria-hidden className="pointer-events-none absolute -right-20 top-10 size-48 rounded-full bg-accent-soft opacity-60 blur-3xl" />
      <div className="relative">
        <div className="flex justify-center">
          <span className="rounded-2xl p-1 ring-1 ring-line">
            <LogoMark className="size-12" />
          </span>
        </div>
        <p className="mt-5 text-center text-[11.5px] font-semibold uppercase tracking-[0.16em] text-accent-ink">Ask Tamra</p>
        <h2 className="mx-auto mt-2 max-w-xl text-balance text-center font-display text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[34px]">
          {firstName ? `What would you like to know, ${firstName}?` : "What would you like to know?"}
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-pretty text-center text-[14.5px] leading-6 text-ink-2">
          Ask about revenue, receivables, pipeline, targets, stock or campaigns in plain language. Every figure is computed
          from the synced records{asOf ? ` as of ${formatDate(asOf)}` : ""}, and you can see exactly how.
        </p>

        <div className="mt-8 grid gap-2.5 sm:grid-cols-2">
          {suggestions.map((s, i) => {
            const Icon = ICONS[s.icon];
            return (
              <button
                key={s.question}
                type="button"
                disabled={disabled}
                onClick={() => onAsk(s.question)}
                style={{ animationDelay: `${i * 40}ms` }}
                className="group flex animate-slide-up items-start gap-3 rounded-2xl bg-surface-2 p-3.5 text-left ring-1 ring-line transition-[background-color,box-shadow,transform] duration-150 hover:-translate-y-px hover:bg-surface hover:shadow-card hover:ring-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] disabled:pointer-events-none disabled:opacity-50"
              >
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", DOMAIN_TONE[s.domain])}>
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-3">{s.domain}</span>
                  <span className="mt-0.5 block text-[14px] font-medium leading-5 text-ink">{s.question}</span>
                </span>
                <ArrowUp className="ml-auto size-4 shrink-0 rotate-45 self-center text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <li className="flex animate-slide-up justify-end">
      <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-[14.5px] leading-6 text-on-brand shadow-xs">
        {text}
      </div>
    </li>
  );
}

function AssistantMessage({
  m,
  compact,
  isLast,
  onRetry,
  fallbackAsOf,
}: {
  m: ChatMessage;
  compact: boolean;
  isLast: boolean;
  onRetry: () => void;
  fallbackAsOf?: string;
}) {
  const streaming = m.status === "streaming";
  const showLive = streaming && !m.content;
  const asOf = m.asOf ?? fallbackAsOf;
  const secs = m.finishedAt && m.startedAt ? (m.finishedAt - m.startedAt) / 1000 : null;
  const [traceOpen, setTraceOpen] = useState(false);
  const traceId = useId();
  const steps = m.steps ?? [];

  return (
    <li className="flex animate-fade-in gap-3">
      <LogoMark className={cn("mt-0.5 shrink-0", compact ? "size-7" : "size-8")} />
      <div className="min-w-0 flex-1">
        <p className="mb-1.5 flex items-center gap-2 text-[12.5px] font-semibold text-ink">
          Tamra
          {asOf && m.status === "done" ? (
            <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-medium text-ink-3">
              Data as of {formatDate(asOf)}
            </span>
          ) : null}
        </p>

        {showLive ? <LiveSteps steps={steps} statusText={m.statusText ?? "Thinking"} /> : null}

        {m.content ? (
          <div className="relative">
            <Markdown text={m.content} />
            {streaming ? (
              <span aria-hidden className="ml-0.5 inline-block h-4 w-[3px] translate-y-0.5 animate-pulse rounded-full bg-brand" />
            ) : null}
          </div>
        ) : null}

        {m.status === "error" && m.error ? (
          <div
            role="alert"
            className={cn(
              "mt-1 flex items-start gap-3 rounded-xl px-3.5 py-3 text-[13.5px] leading-5",
              m.error.code === "unavailable" ? "bg-warning-soft" : "bg-danger-soft",
            )}
          >
            <AlertTriangle
              className={cn("mt-0.5 size-4 shrink-0", m.error.code === "unavailable" ? "text-warning" : "text-danger")}
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <p className={cn("font-semibold", m.error.code === "unavailable" ? "text-warning" : "text-danger")}>
                {m.error.code === "unavailable" ? "Ask Tamra is not switched on yet" : "I couldn't finish that answer"}
              </p>
              <p className="mt-0.5 text-ink-2">{m.error.message}</p>
            </div>
            {isLast && m.error.code !== "unavailable" && m.error.code !== "refusal" ? (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-surface px-2.5 text-[12.5px] font-medium text-ink ring-1 ring-line-strong hover:bg-surface-2"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                Retry
              </button>
            ) : null}
          </div>
        ) : null}

        {m.status === "stopped" ? (
          <p className="mt-1 flex items-center gap-2 text-[12.5px] text-ink-3">
            Stopped.
            {isLast ? (
              <button type="button" onClick={onRetry} className="font-medium text-brand-ink hover:underline">
                Ask again
              </button>
            ) : null}
          </p>
        ) : null}

        {m.note ? <p className="mt-2 text-[12.5px] text-warning">{m.note}</p> : null}

        {!streaming && (steps.length || m.content) ? (
          <>
            <div className="-ml-2 mt-2.5 flex flex-wrap items-center gap-x-1 gap-y-1">
              <TraceToggle steps={steps} open={traceOpen} onToggle={() => setTraceOpen((o) => !o)} controls={traceId} />
              {m.content ? <CopyButton text={m.content} /> : null}
              {secs != null && m.status === "done" ? (
                <span className="tabular inline-flex h-8 items-center px-2 text-[12px] text-ink-3">{secs.toFixed(1)} s</span>
              ) : null}
            </div>
            {traceOpen ? <TracePanel id={traceId} steps={steps} notes={m.notes} /> : null}
          </>
        ) : null}
      </div>
    </li>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked */
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink"
      aria-label={copied ? "Copied" : "Copy answer"}
    >
      {copied ? <Check className="size-3.5 text-success" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function UnavailableNotice({ message, compact }: { message?: string; compact: boolean }) {
  return (
    <div className={cn("mb-3 flex items-start gap-3 rounded-xl bg-warning-soft px-3.5 py-3", compact && "text-[13px]")} role="status">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <div className="min-w-0 text-[13.5px] leading-5">
        <p className="font-semibold text-warning">Ask Tamra is not switched on yet</p>
        <p className="mt-0.5 text-ink-2">
          {message ?? "The server has no ANTHROPIC_API_KEY. Your administrator can add it in the deployment settings."}
        </p>
      </div>
    </div>
  );
}

function Composer({
  compact,
  busy,
  disabled,
  onSend,
  onStop,
  onReset,
}: {
  compact: boolean;
  busy: boolean;
  disabled: boolean;
  onSend: (q: string) => void;
  onStop: () => void;
  onReset?: () => void;
}) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, compact ? 120 : 200)}px`;
  }, [value, compact]);

  const submit = () => {
    const q = value.trim();
    if (!q || busy || disabled) return;
    onSend(q);
    setValue("");
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className={cn(
        "flex items-end gap-2 bg-surface ring-1 ring-line-strong transition-shadow focus-within:ring-2 focus-within:ring-[var(--ring)]",
        compact ? "rounded-xl p-1.5 pl-3" : "rounded-2xl p-2 pl-4 shadow-pop",
      )}
    >
      <label htmlFor={compact ? "ask-tamra-compact" : "ask-tamra"} className="sr-only">
        Ask a question about the business
      </label>
      <textarea
        id={compact ? "ask-tamra-compact" : "ask-tamra"}
        ref={ref}
        rows={1}
        value={value}
        maxLength={2000}
        disabled={disabled}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={disabled ? "Ask Tamra is unavailable" : "Ask about revenue, AR, pipeline, targets, stock…"}
        className={cn(
          "scrollbar-thin min-w-0 flex-1 resize-none bg-transparent py-2 text-ink placeholder:text-ink-3 focus:outline-none disabled:cursor-not-allowed",
          compact ? "text-[14px] leading-5" : "text-[15px] leading-6",
        )}
      />
      {onReset && !busy ? (
        <button
          type="button"
          onClick={onReset}
          title="New chat"
          aria-label="New chat"
          className="grid size-9 shrink-0 place-items-center rounded-xl text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink"
        >
          <RotateCcw className="size-4" aria-hidden />
        </button>
      ) : null}
      {busy ? (
        <button
          type="button"
          onClick={onStop}
          aria-label="Stop"
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-ink text-canvas transition hover:opacity-90"
        >
          <Square className="size-3.5 fill-current" aria-hidden />
        </button>
      ) : (
        <button
          type="submit"
          aria-label="Send"
          disabled={disabled || !value.trim()}
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand text-on-brand shadow-xs transition hover:bg-brand-strong disabled:bg-surface-3 disabled:text-ink-3 disabled:shadow-none"
        >
          <ArrowUp className="size-4" aria-hidden />
        </button>
      )}
    </form>
  );
}
