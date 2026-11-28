import "server-only";

import { requireApiUser } from "@/lib/auth";
import { logEvent } from "@/lib/audit";
import { runFullSync } from "@/lib/sync/run";
import { sameOrigin } from "@/app/api/auth/_shared";

// CEO-triggered refresh ("Refresh data" button). The daily cron uses /api/cron/sync with CRON_SECRET instead.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request): Promise<Response> {
  if (!sameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  const user = await requireApiUser(["ceo"]);
  if (user instanceof Response) return user;

  await logEvent({ userId: user.id, type: "sync", detail: { trigger: "manual", requestedBy: user.email } });
  const res = await runFullSync({ trigger: "manual" });
  const status = res.status === "success" ? 200 : res.status === "skipped" ? 409 : 500;
  return Response.json(
    { status: res.status, dataAsOf: res.dataAsOf, durationMs: res.durationMs, error: res.error },
    { status },
  );
}
