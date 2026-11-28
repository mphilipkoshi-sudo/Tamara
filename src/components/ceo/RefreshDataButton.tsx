"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

type State = { kind: "idle" } | { kind: "running" } | { kind: "done"; text: string } | { kind: "error"; text: string };

export function RefreshDataButton({ empty = false }: { empty?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "idle" });

  async function run() {
    setState({ kind: "running" });
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as { status?: string; dataAsOf?: string; error?: string };
      if (res.ok && body.status === "success") {
        setState({ kind: "done", text: `Updated · data as of ${body.dataAsOf ?? "today"}` });
        router.refresh();
      } else if (res.status === 409) {
        setState({ kind: "error", text: "A refresh is already running. Try again in a few minutes." });
      } else {
        setState({ kind: "error", text: body.error ? `Refresh failed: ${body.error}` : `Refresh failed (${res.status}).` });
      }
    } catch {
      setState({ kind: "error", text: "Refresh failed: network error." });
    }
  }

  const running = state.kind === "running";
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant={empty ? "primary" : "secondary"}
        size="sm"
        onClick={run}
        disabled={running}
        leadingIcon={<RefreshCw className={running ? "size-4 animate-spin" : "size-4"} />}
      >
        {running ? "Refreshing… (2–3 min)" : empty ? "Load data now" : "Refresh data"}
      </Button>
      {state.kind === "done" || state.kind === "error" ? (
        <span role="status" className={state.kind === "error" ? "text-xs text-danger" : "text-xs text-ink-2"}>
          {state.text}
        </span>
      ) : null}
    </div>
  );
}
