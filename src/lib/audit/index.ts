import "server-only";

import { and, desc, eq, lt, type SQL } from "drizzle-orm";
import type { AuditEventType, SessionUser } from "../contracts";
import { getDb } from "../db/client";
import { auditEvents, users } from "../db/schema";

export interface LogEventInput {
  userId?: string | null;
  type: AuditEventType;
  /** Never put passwords, tokens or secrets in here. */
  detail?: Record<string, unknown>;
  ip?: string | null;
}

export interface AuditEvent {
  id: number;
  at: string;
  type: AuditEventType;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  detail: Record<string, unknown> | null;
  ip: string | null;
}

export class AuditAccessError extends Error {
  constructor() {
    super("Only the CEO may read the audit log");
    this.name = "AuditAccessError";
  }
}

const REDACT = /pass(word)?|secret|token|authorization|cookie|api[_-]?key/i;

function sanitize(detail: Record<string, unknown> | undefined): Record<string, unknown> | null {
  if (!detail) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(detail)) {
    if (REDACT.test(k)) continue;
    out[k] = typeof v === "string" && v.length > 2000 ? v.slice(0, 2000) + "…" : v;
  }
  return out;
}

/**
 * Append an audit event. Never throws (an audit write failure is reported to the server log and
 * swallowed so it cannot break the user's request). Returns true when the row was written.
 */
export async function logEvent(input: LogEventInput & { at?: string }): Promise<boolean> {
  try {
    const db = await getDb();
    await db.insert(auditEvents).values({
      at: input.at ?? new Date().toISOString(),
      userId: input.userId ?? null,
      type: input.type,
      detail: sanitize(input.detail),
      ip: input.ip ? input.ip.slice(0, 64) : null,
    });
    return true;
  } catch (err) {
    console.error("[audit] failed to write event", input.type, err);
    return false;
  }
}

/** Recent audit events, newest first. CEO only. */
export async function listEvents(
  user: SessionUser,
  opts: { limit?: number; type?: AuditEventType; userId?: string; beforeId?: number } = {},
): Promise<AuditEvent[]> {
  if (user.role !== "ceo") {
    await logEvent({ userId: user.id, type: "access_denied", detail: { resource: "audit_log" } });
    throw new AuditAccessError();
  }
  const limit = Math.min(Math.max(Math.trunc(opts.limit ?? 100), 1), 1000);
  const where: SQL[] = [];
  if (opts.type) where.push(eq(auditEvents.type, opts.type));
  if (opts.userId) where.push(eq(auditEvents.userId, opts.userId));
  if (opts.beforeId) where.push(lt(auditEvents.id, opts.beforeId));

  const db = await getDb();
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
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    at: r.at,
    type: r.type as AuditEventType,
    userId: r.userId,
    userEmail: r.userEmail ?? null,
    userName: r.userName ?? null,
    detail: (r.detail as Record<string, unknown> | null) ?? null,
    ip: r.ip,
  }));
}
