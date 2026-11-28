"use client";

import { ChevronDown, CircleCheck, CircleX, Database, LoaderCircle, Sigma } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { formatNumber } from "@/components/ui/format";
import type { TraceStep } from "./useChat";

const TOOL_NAMES: Record<string, string> = {
  run_sql: "SQL query",
  get_business_overview: "KPI overview",
  get_receivables: "Receivables",
  get_pipeline: "Pipeline",
  get_targets_vs_actual: "Targets vs actual",
  get_pnl: "P&L",
  get_marketing_performance: "Marketing",
};

function rowsLabel(s: TraceStep) {
  if (s.status === "running") return "running…";
  if (s.status === "error") return "failed";
  const n = s.rowCount ?? 0;
  return `${formatNumber(n)} ${n === 1 ? "row" : "rows"}${s.truncated ? " (capped)" : ""}`;
}

/** Live list of tool calls while the answer is being prepared. */
export function LiveSteps({ steps, statusText }: { steps: TraceStep[]; statusText?: string }) {
  return (
    <div className="space-y-2" aria-live="polite">
      {steps.map((s) => (
        <div key={s.id} className="flex items-center gap-2.5 text-[13px] animate-fade-in">
          <StepIcon status={s.status} />
          <span className="min-w-0 flex-1 truncate text-ink-2">{s.label}</span>
          <span className="tabular shrink-0 text-[12px] text-ink-3">{rowsLabel(s)}</span>
        </div>
      ))}
      {statusText && !steps.some((s) => s.status === "running") ? (
        <div className="flex items-center gap-2.5 text-[13px] text-ink-3">
          <span className="relative flex size-4 items-center justify-center" aria-hidden>
            <span className="absolute inline-flex size-2.5 animate-ping rounded-full bg-brand/40" />
            <span className="relative inline-flex size-1.5 rounded-full bg-brand" />
          </span>
          <span className="bg-gradient-to-r from-ink-3 via-ink to-ink-3 bg-[length:200%_100%] bg-clip-text text-transparent animate-shimmer">
            {statusText}…
          </span>
        </div>
      ) : null}
    </div>
  );
}

function StepIcon({ status }: { status: TraceStep["status"] }) {
  if (status === "running") return <LoaderCircle className="size-4 shrink-0 animate-spin text-brand-ink" aria-label="Running" />;
  if (status === "error") return <CircleX className="size-4 shrink-0 text-danger" aria-label="Failed" />;
  return <CircleCheck className="size-4 shrink-0 text-success" aria-label="Done" />;
}

function inputSummary(input?: Record<string, unknown>) {
  if (!input) return null;
  const parts = Object.entries(input)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v)}`);
  return parts.length ? parts.join(" · ") : "no filters (all data)";
}

/** The "How I got this" toggle button. Pair with <TracePanel> rendered below the action row. */
export function TraceToggle({
  steps,
  open,
  onToggle,
  controls,
}: {
  steps: TraceStep[];
  open: boolean;
  onToggle: () => void;
  controls: string;
}) {
  const sqlCount = steps.filter((s) => s.name === "run_sql").length;
  const failed = steps.filter((s) => s.status === "error").length;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
    >
      <Database className="size-3.5" aria-hidden />
      How I got this
      <span className="text-ink-3">
        · {steps.length ? `${steps.length} ${steps.length === 1 ? "step" : "steps"}` : "no data lookups"}
        {sqlCount ? `, ${sqlCount} SQL` : ""}
        {failed ? `, ${failed} failed` : ""}
      </span>
      <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden />
    </button>
  );
}

/** Every tool call with its SQL / filters, row counts and timing, plus any working notes. */
export function TracePanel({ id, steps, notes }: { id: string; steps: TraceStep[]; notes?: string[] }) {
  return (
    <div id={id} className="mt-2 space-y-2 animate-slide-up">
      {!steps.length ? (
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-[12.5px] text-ink-3 ring-1 ring-line">
          No data was looked up for this reply, so it contains no figures from the records.
        </p>
      ) : null}
      {steps.map((s, i) => (
        <div key={s.id} className="overflow-hidden rounded-xl bg-surface-2 ring-1 ring-line">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-3 py-2">
            <span className="tabular grid size-5 place-items-center rounded-md bg-surface-3 text-[11px] font-semibold text-ink-2">
              {i + 1}
            </span>
            {s.name === "run_sql" ? (
              <Database className="size-3.5 text-ink-3" aria-hidden />
            ) : (
              <Sigma className="size-3.5 text-ink-3" aria-hidden />
            )}
            <span className="min-w-0 flex-1 text-[13px] font-medium text-ink">{s.label}</span>
            <span className="text-[11.5px] uppercase tracking-[0.06em] text-ink-3">{TOOL_NAMES[s.name] ?? s.name}</span>
            <span
              className={cn(
                "tabular rounded-full px-2 py-0.5 text-[11.5px] font-medium",
                s.status === "error" ? "bg-danger-soft text-danger" : "bg-surface text-ink-2 ring-1 ring-line",
              )}
            >
              {rowsLabel(s)}
              {s.ms != null ? ` · ${s.ms < 1000 ? `${s.ms} ms` : `${(s.ms / 1000).toFixed(1)} s`}` : ""}
            </span>
          </div>
          {s.sql ? (
            <pre className="scrollbar-thin max-h-64 overflow-auto border-t border-line bg-surface px-3 py-2.5 font-mono text-[12px] leading-5 text-ink-2">
              {s.sql.trim()}
            </pre>
          ) : s.input ? (
            <p className="border-t border-line bg-surface px-3 py-2 text-[12.5px] text-ink-3">
              Dashboard definition · {inputSummary(s.input)}
            </p>
          ) : null}
          {s.error ? <p className="border-t border-line bg-danger-soft px-3 py-2 text-[12.5px] text-danger">{s.error}</p> : null}
        </div>
      ))}
      {notes?.length ? (
        <div className="rounded-xl bg-surface-2 px-3 py-2 text-[12.5px] leading-5 text-ink-3 ring-1 ring-line">
          <p className="mb-1 font-medium text-ink-2">Working notes</p>
          {notes.map((n, i) => (
            <p key={i} className="whitespace-pre-wrap">
              {n}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
