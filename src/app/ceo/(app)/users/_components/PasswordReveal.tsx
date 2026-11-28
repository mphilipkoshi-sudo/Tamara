"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button, Callout } from "@/components/ui";

/** Shows a generated password once, with copy-to-clipboard. Nothing is stored in the browser. */
export function PasswordReveal({ email, password }: { email?: string; password: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="space-y-3">
      <Callout tone="warning" title="Copy this password now">
        It is shown only once and cannot be recovered. Share it through a secure channel; the user should keep it private.
      </Callout>
      <div className="rounded-xl border border-line bg-surface-2 p-4">
        {email ? <p className="text-[12.5px] text-ink-3">{email}</p> : null}
        <div className="mt-1 flex items-center gap-3">
          <code className="min-w-0 flex-1 select-all break-all font-mono text-[15px] font-semibold tracking-wide text-ink" aria-label="Generated password">
            {password}
          </code>
          <Button size="sm" variant="secondary" onClick={copy} leadingIcon={copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}>
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </div>
    </div>
  );
}
