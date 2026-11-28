import { Search } from "lucide-react";
import { Input } from "@/components/ui";
import type { SearchParams } from "./params";

/** GET search box that keeps the other filters as hidden fields (works without JS). */
export function SearchForm({
  params,
  name = "q",
  placeholder,
  label,
  keep,
}: {
  params: SearchParams;
  name?: string;
  placeholder: string;
  label: string;
  /** Params to carry over. */
  keep: string[];
}) {
  const value = typeof params[name] === "string" ? (params[name] as string) : "";
  return (
    <form method="get" role="search" className="w-full sm:w-64">
      {keep.map((k) => {
        const v = params[k];
        const s = Array.isArray(v) ? v[0] : v;
        return s ? <input key={k} type="hidden" name={k} value={s} /> : null;
      })}
      <label className="sr-only" htmlFor={`search-${name}`}>
        {label}
      </label>
      <Input
        id={`search-${name}`}
        name={name}
        type="search"
        defaultValue={value}
        placeholder={placeholder}
        leadingIcon={<Search className="size-4" aria-hidden />}
        className="h-9"
      />
    </form>
  );
}
