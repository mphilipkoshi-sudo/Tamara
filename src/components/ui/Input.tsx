import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

export const controlClasses =
  "h-10 w-full min-w-0 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 text-sm text-ink shadow-xs outline-none transition-[border-color,box-shadow] placeholder:text-ink-3 hover:border-[color-mix(in_oklab,var(--ink)_28%,transparent)] focus:border-brand focus:ring-4 focus:ring-[var(--ring)]/25 disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/20";

type FieldProps = {
  label?: ReactNode;
  /** id of the control the label points to. */
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
};

/** Label + control + hint/error. Use around Input, Select, PasswordInput. */
export function Field({ label, htmlFor, hint, error, className, children }: FieldProps) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label ? (
        <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink-2">
          {label}
        </label>
      ) : null}
      {children}
      {error ? (
        <p className="text-[12.5px] font-medium text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12.5px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

type InputProps = ComponentProps<"input"> & {
  /** Icon inside the left edge. */
  leadingIcon?: ReactNode;
  invalid?: boolean;
};

export function Input({ leadingIcon, invalid, className, ...rest }: InputProps) {
  if (!leadingIcon) {
    return <input aria-invalid={invalid || undefined} className={cn(controlClasses, className)} {...rest} />;
  }
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-3 [&>svg]:size-4">
        {leadingIcon}
      </span>
      <input aria-invalid={invalid || undefined} className={cn(controlClasses, "pl-9", className)} {...rest} />
    </div>
  );
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cn(controlClasses, "h-auto min-h-24 py-2.5 leading-6", className)} {...rest} />;
}
