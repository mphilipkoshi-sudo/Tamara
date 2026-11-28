import "server-only";

import { and, desc, eq, lt, sql, type SQL } from "drizzle-orm";
import type { AuditEventType, SessionUser } from "@/lib/contracts";
import { getDb } from "@/lib/db";
import { auditEvents, users } from "@/lib/db/schema";
import { AuditAccessError, logEvent, type AuditEvent } from "@/lib/audit";

// The Auth lane's listEvents has no date filter or counts, so the audit page reads the table here.
// Same rule as listEvents: CEO only, and a refusal is logged.

export const AUDIT_TYPES: AuditEventType[] = [
  "login",
  "login_failed",
  "logout",
  "chat_question",
  "export",
  "user_created",
  "user_updated",
  "access_denied",
  "sync",
];

export interface AuditQuery {
  type?: AuditEventType;
  userId?: string;
  /** inclusive, YYYY-MM-DD (UTC date of the event) */
  from?: string;
  to?: string;
  beforeId?: number;
  limit?: number;
}

async function assertCeo(user: SessionUser) {
  if (user.role !== "ceo") {
    await logEvent({ userId: user.id, type: "access_denied", detail: { resource: "audit_log" } });
    throw new AuditAccessError();
  }
}

function conds(q: AuditQuery, withCursor: boolean): SQL[] {
  const c: SQL[] = [];
  if (q.type) c.push(eq(auditEvents.type, q.type));
  if (q.userId) c.push(eq(auditEvents.userId, q.userId));
  if (q.from) c.push(sql`substr(${auditEvents.at}, 1, 10) >= ${q.from}`);
  if (q.to) c.push(sql`substr(${auditEvents.at}, 1, 10) <= ${q.to}`);
  if (withCursor && q.beforeId) c.push(lt(auditEvents.id, q.beforeId));
  return c;
}

/** One page of events (newest first) + whether older ones exist. */
export async function queryAuditEvents(user: SessionUser, q: AuditQuery): Promise<{ events: AuditEvent[]; nextBeforeId: number | null }> {
  await assertCeo(user);
  const limit = Math.min(Math.max(Math.trunc(q.limit ?? 50), 1), 200);
  const db = await getDb();
  const where = conds(q, true);
  const rows = await db
    .select({
      id: auditEvents.id,
      at: auditEvents.at,
      type: auditEvents.type,
      userId: auditEvents.userId,
      detail: auditEvents.detail,
      ip: auditEvents.ip,
      userEmail: users.email,
      userName: users.name,
    })
    .from(auditEvents)
    .leftJoin(users, eq(users.id, auditEvents.userId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(auditEvents.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  return {
    events: page.map((r) => ({
      id: r.id,
      at: r.at,
      type: r.type as AuditEventType,
      userId: r.userId,
      userEmail: r.userEmail ?? null,
      userName: r.userName ?? null,
      detail: (r.detail as Record<string, unknown> | null) ?? null,
      ip: r.ip,
    })),
    nextBeforeId: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
  };
}

/** Event counts by type for the current filters (ignores the type filter and the cursor). */
export async function countAuditEvents(user: SessionUser, q: AuditQuery): Promise<Record<string, number>> {
  await assertCeo(user);
  const db = await getDb();
  const where = conds({ ...q, type: undefined }, false);
  const rows = await db
    .select({ type: auditEvents.type, n: sql<number>`count(*)` })
    .from(auditEvents)
    .where(where.length ? and(...where) : undefined)
    .groupBy(auditEvents.type);
  return Object.fromEntries(rows.map((r) => [r.type, Number(r.n) || 0]));
}
