"use client";

import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { cn } from "./cn";
import { controlClasses } from "./Input";

/** Password field with a show/hide toggle. */
export function PasswordInput({ className, invalid, ...rest }: Omit<ComponentProps<"input">, "type"> & { invalid?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-3">
        <LockKeyhole className="size-4" aria-hidden />
      </span>
      <input
        type={shown ? "text" : "password"}
        aria-invalid={invalid || undefined}
        className={cn(controlClasses, "pl-9 pr-10", className)}
        {...rest}
      />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? "Hide password" : "Show password"}
        aria-pressed={shown}
        className="absolute inset-y-0 right-1 my-1 grid w-8 place-items-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink"
      >
        {shown ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </button>
    </div>
  );
}
