"use client";

import { Calendar, Check, ChevronDown } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useRef, useState, useTransition } from "react";
import { cn } from "./cn";
import { DATE_RANGE_PRESETS, dateRangeFromSearchParams, resolveDateRange, type DateRange, type DateRangePreset } from "./date-range";
import { formatDateRange, formatDate } from "./format";
import { controlClasses } from "./Input";

type DateRangePickerProps = {
  /** Dataset "today" (data_as_of, "YYYY-MM-DD"). Presets are relative to this, never the wall clock. */
  asOf: string;
  /** Preset used when the URL has no ?range. Default "ytd". */
  defaultPreset?: DateRangePreset;
  /** Limit the preset list. */
  presets?: Exclude<DateRangePreset, "custom">[];
  /** Hide the custom range footer. */
  allowCustom?: boolean;
  /**
   * Without onChange the picker writes ?range=&from=&to= to the URL (server pages re-render).
   * With onChange it is controlled by the caller (client pages).
   */
  onChange?: (range: DateRange) => void;
  value?: DateRange;
  className?: string;
};

/** Wrapped in Suspense so pages that render statically still build (useSearchParams). */
export function DateRangePicker(props: DateRangePickerProps) {
  return (
    <Suspense
      fallback={
        <span className={cn(controlClasses, "inline-flex w-auto items-center gap-2 text-ink-3", props.className)}>
          <Calendar className="size-4" aria-hidden /> Date range
        </span>
      }
    >
      <DateRangePickerInner {...props} />
    </Suspense>
  );
}

function DateRangePickerInner({
  asOf,
  defaultPreset = "ytd",
  presets,
  allowCustom = true,
  onChange,
  value,
  className,
}: DateRangePickerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const current = value ?? dateRangeFromSearchParams(params, asOf, defaultPreset);
  const [from, setFrom] = useState(current.from ?? "");
  const [to, setTo] = useState(current.to);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const list = DATE_RANGE_PRESETS.filter((p) => !presets || presets.includes(p.value));

  const commit = (range: DateRange) => {
    setOpen(false);
    if (onChange) return onChange(range);
    const next = new URLSearchParams(params.toString());
    next.set("range", range.preset);
    if (range.preset === "custom") {
      if (range.from) next.set("from", range.from);
      next.set("to", range.to);
    } else {
      next.delete("from");
      next.delete("to");
    }
    next.delete("page");
    start(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  };

  const presetLabel = current.preset === "custom" ? "Custom range" : (DATE_RANGE_PRESETS.find((p) => p.value === current.preset)?.label ?? "Range");
  const rangeLabel = current.from ? formatDateRange(current.from, current.to) : `Up to ${formatDate(current.to)}`;

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className={cn(controlClasses, "inline-flex w-auto items-center gap-2 pr-3 text-left", pending && "opacity-70")}
      >
        <Calendar className="size-4 text-ink-3" aria-hidden />
        <span className="font-medium text-ink">{presetLabel}</span>
        <span className="hidden text-ink-3 md:inline">· {rangeLabel}</span>
        <ChevronDown className="ml-1 size-4 text-ink-3" aria-hidden />
      </button>
      {open ? (
        <div className="absolute left-0 z-40 mt-2 w-72 origin-top-left animate-slide-up rounded-xl border border-line bg-surface p-1.5 shadow-pop">
          <ul id={listId} role="listbox" aria-label="Date range">
            {list.map((p) => {
              const r = resolveDateRange(p.value, asOf);
              const selected = current.preset === p.value;
              return (
                <li key={p.value} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onClick={() => commit(r)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] hover:bg-surface-3"
                  >
                    <span className="grid w-4 place-items-center">
                      {selected ? <Check className="size-4 text-brand-ink" strokeWidth={3} aria-hidden /> : null}
                    </span>
                    <span className={cn("flex-1", selected ? "font-semibold text-ink" : "text-ink-2")}>{p.label}</span>
                    <span className="tabular text-[11.5px] text-ink-3">{r.from ? formatDateRange(r.from, r.to).replace(/ \d{4}$/, "") : ""}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {allowCustom ? (
            <form
              className="mt-1.5 border-t border-line px-2.5 pb-1.5 pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                commit(resolveDateRange("custom", asOf, { from, to }));
              }}
            >
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3">Custom range</p>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  aria-label="From"
                  value={from}
                  max={asOf}
                  onChange={(e) => setFrom(e.target.value)}
                  className={cn(controlClasses, "h-8 px-2 text-[12.5px]")}
                />
                <span className="text-ink-3">–</span>
                <input
                  type="date"
                  aria-label="To"
                  value={to}
                  max={asOf}
                  onChange={(e) => setTo(e.target.value)}
                  className={cn(controlClasses, "h-8 px-2 text-[12.5px]")}
                />
              </div>
              <button
                type="submit"
                disabled={!from || !to}
                className="mt-2.5 h-8 w-full rounded-lg bg-brand text-[13px] font-medium text-on-brand disabled:opacity-50"
              >
                Apply
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
