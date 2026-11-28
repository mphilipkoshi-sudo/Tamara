"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useTransition } from "react";
import { Select, type SelectOption } from "./Select";

type UrlSelectProps = {
  /** Search param this select controls, e.g. "owner". */
  param: string;
  options: SelectOption[];
  /** Label for the "" option; selecting it removes the param. */
  placeholder?: string;
  /** Accessible label (filters usually have no visible label). */
  label: string;
  size?: "sm" | "md";
  className?: string;
};

/**
 * A filter select that writes its value to the URL (?param=value) so a server page
 * re-renders against the new slice. Keeps other params; resets `page`.
 */
export function UrlSelect(props: UrlSelectProps) {
  return (
    <Suspense fallback={<Select aria-label={props.label} options={props.options} placeholder={props.placeholder} size={props.size} className={props.className} disabled />}>
      <UrlSelectInner {...props} />
    </Suspense>
  );
}

function UrlSelectInner({ param, options, placeholder, label, size = "md", className }: UrlSelectProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const value = params.get(param) ?? "";
  return (
    <Select
      aria-label={label}
      options={options}
      placeholder={placeholder}
      size={size}
      value={value}
      className={className}
      data-pending={pending || undefined}
      onChange={(e) => {
        const next = new URLSearchParams(params.toString());
        if (e.target.value) next.set(param, e.target.value);
        else next.delete(param);
        next.delete("page");
        const qs = next.toString();
        start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
      }}
    />
  );
}
