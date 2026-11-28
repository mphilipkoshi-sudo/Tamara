import "server-only";

// Per-email lockout, backed by audit_events so it holds across server instances and restarts:
// 5 failed sign-ins for one email within 15 minutes lock that email until the oldest of those
// failures is 15 minutes old. A successful sign-in clears the count. Attempts made while locked are
// logged (reason "locked") but do not extend the lock. Unknown emails lock too (no account enumeration).
import { sql } from "drizzle-orm";
import { getDb } from "../db/client";
import { IP_MAX_ATTEMPTS, IP_WINDOW_MS, LOCKOUT_MAX_FAILURES, LOCKOUT_WINDOW_MS } from "./constants";

export interface LockState {
  locked: boolean;
  /** Failures counted inside the window (after the last successful sign-in). */
  failures: number;
  /** When the lock lifts (ISO), if locked. */
  lockedUntil: string | null;
}

/**
 * Pure lock computation. `failureTimes` are ISO timestamps of counted failures; `lastSuccess` the last
 * successful sign-in for the email (or null).
 */
export function computeLockState(failureTimes: string[], lastSuccess: string | null, now: Date): LockState {
  const windowStart = now.getTime() - LOCKOUT_WINDOW_MS;
  const floor = Math.max(windowStart, lastSuccess ? Date.parse(lastSuccess) : -Infinity);
  const counted = failureTimes
    .map((t) => Date.parse(t))
    .filter((t) => Number.isFinite(t) && t > floor && t <= now.getTime())
    .sort((a, b) => b - a);
  if (counted.length < LOCKOUT_MAX_FAILURES) return { locked: false, failures: counted.length, lockedUntil: null };
  // Unlocks when the Nth most recent failure leaves the window.
  const until = counted[LOCKOUT_MAX_FAILURES - 1] + LOCKOUT_WINDOW_MS;
  return { locked: true, failures: counted.length, lockedUntil: new Date(until).toISOString() };
}

export async function getLockState(email: string, now: Date = new Date()): Promise<LockState> {
  const db = await getDb();
  const since = new Date(now.getTime() - LOCKOUT_WINDOW_MS).toISOString();
  const e = email.toLowerCase();
  const rows = await db.all<{ at: string; type: string }>(sql`
    SELECT at, type FROM audit_events
    WHERE at >= ${since}
      AND type IN ('login_failed', 'login')
      AND json_extract(detail, '$.email') = ${e}
      AND (type = 'login' OR coalesce(json_extract(detail, '$.reason'), '') <> 'locked')
    ORDER BY at DESC
    LIMIT 50
  `);
  const lastSuccess = rows.find((r) => r.type === "login")?.at ?? null;
  const failures = rows.filter((r) => r.type === "login_failed").map((r) => r.at);
  return computeLockState(failures, lastSuccess, now);
}

// ---- Best-effort per-IP throttle (in memory, per instance) ----
const ipHits = new Map<string, number[]>();

/** Records an attempt from `ip` and returns false when the IP is over its budget. */
export function takeIpAttempt(ip: string | null, now: number = Date.now()): boolean {
  if (!ip) return true;
  const since = now - IP_WINDOW_MS;
  const hits = (ipHits.get(ip) ?? []).filter((t) => t > since);
  if (hits.length >= IP_MAX_ATTEMPTS) {
    ipHits.set(ip, hits);
    return false;
  }
  hits.push(now);
  ipHits.set(ip, hits);
  if (ipHits.size > 10_000) {
    for (const [k, v] of ipHits) if (!v.some((t) => t > since)) ipHits.delete(k);
  }
  return true;
}

export function _resetIpThrottle() {
  ipHits.clear();
}
