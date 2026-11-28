import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "./cn";
import { controlClasses } from "./Input";

export type SelectOption = { value: string; label: string; disabled?: boolean };

type SelectProps = Omit<ComponentProps<"select">, "children" | "size"> & {
  options: SelectOption[];
  /** Optional first option with value "" (e.g. "All owners"). */
  placeholder?: string;
  size?: "sm" | "md";
  invalid?: boolean;
};

/** Native select, styled. Works in plain <form method="get"> filters with no JS. */
export function Select({ options, placeholder, size = "md", invalid, className, ...rest }: SelectProps) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <select
        aria-invalid={invalid || undefined}
        className={cn(controlClasses, "cursor-pointer appearance-none pr-9", size === "sm" && "h-8 rounded-lg text-[13px]")}
        {...rest}
      >
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
    </div>
  );
}
