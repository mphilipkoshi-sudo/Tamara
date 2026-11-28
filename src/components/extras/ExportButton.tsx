"use client";

import { Download, Printer } from "lucide-react";
import { useState } from "react";
import { Button, buttonClasses, useToast, type ButtonSize, type ButtonVariant } from "@/components/ui";
import { DATASET_INFO, type ExportDataset } from "@/lib/export/catalog";

type ExportButtonProps = {
  /** A CSV dataset, or "summary" for the printable executive summary (CEO only). */
  dataset: ExportDataset | "summary";
  /** Optional filters; each dataset honours only the ones listed in DATASET_INFO[dataset].params. */
  params?: { from?: string | null; to?: string | null; owner?: string | null };
  label?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
};

function exportUrl(dataset: string, params: ExportButtonProps["params"]) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v) q.set(k, v);
  const qs = q.toString();
  return `/api/export/${encodeURIComponent(dataset)}${qs ? `?${qs}` : ""}`;
}

/**
 * Download a CSV export (or open the printable summary). The server checks the role per dataset; this
 * button only shows a friendly message when it refuses.
 */
export function ExportButton({ dataset, params, label, variant = "secondary", size = "sm", className }: ExportButtonProps) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const href = exportUrl(dataset, params);

  if (dataset === "summary") {
    return (
      <a href={href} target="_blank" rel="noopener" className={buttonClasses(variant, size, className)}>
        <Printer className="size-4" aria-hidden />
        {label ?? "Executive summary (PDF)"}
      </a>
    );
  }

  const name = DATASET_INFO[dataset].label;
  async function download() {
    setBusy(true);
    try {
      const res = await fetch(href, { credentials: "same-origin", cache: "no-store" });
      if (!res.ok) {
        toast({
          tone: "danger",
          title: res.status === 403 ? "You can't export this data" : res.status === 401 ? "Your session has ended" : "Export failed",
          description: res.status === 401 ? "Sign in again, then retry." : res.status === 403 ? undefined : "Please try again in a moment.",
        });
        return;
      }
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") ?? "";
      const file = /filename="([^"]+)"/.exec(cd)?.[1] ?? `tamra-${dataset}.csv`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast({ tone: "success", title: `${name} exported`, description: file });
    } catch {
      toast({ tone: "danger", title: "Export failed", description: "Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      loading={busy}
      leadingIcon={<Download className="size-4" aria-hidden />}
      onClick={download}
      aria-label={label ? undefined : `Export ${name} as CSV`}
    >
      {label ?? "Export CSV"}
    </Button>
  );
}
