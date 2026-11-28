import "server-only";

import { timingSafeEqual } from "node:crypto";
import { runFullSync } from "@/lib/sync/run";

// Vercel Cron calls GET with `Authorization: Bearer ${CRON_SECRET}`.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A full sync makes ~280 API calls; at 120 req/min that is ~2.5 minutes of rate-limit waiting.
export const maxDuration = 300;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // never run unauthenticated
  const header = req.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(header);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

async function handle(req: Request): Promise<Response> {
  if (!authorized(req)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const res = await runFullSync({ trigger: "cron" });
  const status = res.status === "success" ? 200 : res.status === "skipped" ? 409 : 500;
  return Response.json(
    {
      status: res.status,
      runId: res.runId,
      dataAsOf: res.dataAsOf,
      counts: res.counts,
      apiRequests: res.apiRequests,
      durationMs: res.durationMs,
      error: res.error,
    },
    { status },
  );
}

export const GET = handle;
export const POST = handle;
