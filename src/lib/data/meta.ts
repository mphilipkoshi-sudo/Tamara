import "server-only";

import { desc, eq } from "drizzle-orm";
import type { SessionUser } from "@/lib/contracts";
import { syncRuns } from "@/lib/db/schema";
import { dataAsOf, getDb, type IsoDate } from "./_shared";

export interface SyncInfo {
  id: number;
  status: "running" | "success" | "failed";
  trigger: string | null;
  startedAt: string;
  finishedAt: string | null;
  dataAsOf: IsoDate | null;
  counts: Record<string, number> | null;
  apiRequests: number | null;
  error: string | null;
}

/**
 * "Today" for the dataset (data_as_of of the latest successful sync; fallback 2026-11-26).
 * Not sensitive, so it takes no user. Use it instead of the wall clock everywhere.
 */
export async function getDataAsOf(): Promise<IsoDate> {
  return dataAsOf();
}

/**
 * Latest sync run. By default the latest SUCCESSFUL one (what the data on screen comes from);
 * pass { includeFailed: true } for the latest attempt of any status.
 * Any signed-in role may read it (freshness badge). Error text is only returned to the CEO.
 */
export async function getLastSync(user: SessionUser, opts: { includeFailed?: boolean } = {}): Promise<SyncInfo | null> {
  const db = await getDb();
  const q = db.select().from(syncRuns);
  const rows = await (opts.includeFailed ? q : q.where(eq(syncRuns.status, "success"))).orderBy(desc(syncRuns.id)).limit(1);
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    status: r.status,
    trigger: r.trigger,
    startedAt: r.startedAt,
    finishedAt: r.finishedAt,
    dataAsOf: r.dataAsOf,
    counts: r.counts ?? null,
    apiRequests: r.apiRequests,
    error: user.role === "ceo" ? r.error : null,
  };
}

/** Recent sync runs, newest first. CEO only (ops view). */
export async function listSyncRuns(user: SessionUser, limit = 20): Promise<SyncInfo[]> {
  if (user.role !== "ceo") return [];
  const db = await getDb();
  const rows = await db.select().from(syncRuns).orderBy(desc(syncRuns.id)).limit(Math.min(100, Math.max(1, limit)));
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    trigger: r.trigger,
    startedAt: r.startedAt,
    finishedAt: r.finishedAt,
    dataAsOf: r.dataAsOf,
    counts: r.counts ?? null,
    apiRequests: r.apiRequests,
    error: r.error,
  }));
}
