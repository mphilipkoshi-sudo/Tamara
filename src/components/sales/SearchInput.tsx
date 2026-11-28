"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useTransition } from "react";
import { Input, cn } from "@/components/ui";

type Props = { param?: string; placeholder: string; label: string; className?: string };

/** Search box that writes ?q= to the URL (debounced), keeping other filters and resetting the page. */
export function SearchInput(props: Props) {
  return (
    <Suspense fallback={<Input aria-label={props.label} placeholder={props.placeholder} disabled className={props.className} />}>
      <Inner {...props} />
    </Suspense>
  );
}

function Inner({ param = "q", placeholder, label, className }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(params.get(param) ?? "");
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const urlValue = params.get(param) ?? "";

  useEffect(() => setValue(urlValue), [urlValue]);

  const push = (v: string) => {
    const next = new URLSearchParams(params.toString());
    if (v.trim()) next.set(param, v.trim());
    else next.delete(param);
    next.delete("page");
    const qs = next.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  return (
    <form
      role="search"
      className={cn("relative min-w-0", className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (timer.current) clearTimeout(timer.current);
        push(value);
      }}
    >
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        leadingIcon={<Search aria-hidden />}
        data-pending={pending || undefined}
        className="pr-8 [&::-webkit-search-cancel-button]:hidden"
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => push(v), 350);
        }}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setValue("");
            push("");
          }}
          className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      ) : null}
    </form>
  );
}
