import "server-only";

// CEO account recovery for a deployment where the CEO can no longer sign in.
//
// The owner sets RECOVER_CEO_EMAIL and RECOVER_CEO_PASSWORD in the hosting environment (only someone who controls
// the deployment can do that) and redeploys. The next sign-in at the CEO door with exactly those credentials:
//   - resets the password of the CEO with that email (and reactivates it), or
//   - if no user has that email, creates a new CEO with it (the old account can then be deactivated in Users).
// Each recovery password works ONCE: its HMAC fingerprint is stored in the audit log and never applied again.
// A sales account with that email is never touched. /api/health warns while the variables are set.
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { getDb } from "../db/client";
import { auditEvents, users } from "../db/schema";
import { hashPassword, passwordPolicyError } from "./password";

export type RecoveryStatus =
  | { active: false }
  | { active: true; problem: string | null; used: boolean };

function recoveryEnv(): { email: string; password: string } | null {
  const email = process.env.RECOVER_CEO_EMAIL?.trim().toLowerCase();
  const password = process.env.RECOVER_CEO_PASSWORD;
  if (!email || !password) return null;
  return { email, password };
}

function fingerprint(email: string, password: string): string {
  const key = process.env.SESSION_SECRET || "tamra-recovery";
  return createHmac("sha256", key).update(`${email}\n${password}`).digest("hex").slice(0, 32);
}

function sameString(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function configProblem(env: { email: string; password: string }): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.email)) return "RECOVER_CEO_EMAIL does not look like an email address.";
  if (env.password !== env.password.trim()) return "RECOVER_CEO_PASSWORD starts or ends with a space or line break.";
  return passwordPolicyError(env.password);
}

async function alreadyUsed(fp: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .select({ id: auditEvents.id })
    .from(auditEvents)
    .where(and(eq(auditEvents.type, "user_updated"), like(auditEvents.detail, `%"recoveryFingerprint":"${fp}"%`)))
    .limit(1);
  return rows.length > 0;
}

export async function getRecoveryStatus(): Promise<RecoveryStatus> {
  const env = recoveryEnv();
  if (!env) return { active: false };
  return { active: true, problem: configProblem(env), used: await alreadyUsed(fingerprint(env.email, env.password)) };
}

/**
 * True when (email, password) are exactly the configured, unused recovery credentials and the CEO account was
 * reset or created. The caller then continues the normal sign-in, which now succeeds.
 */
export async function applyCeoRecoveryIfRequested(email: string, password: string, ip: string | null): Promise<boolean> {
  const env = recoveryEnv();
  if (!env || configProblem(env)) return false;
  if (!sameString(email, env.email) || !sameString(password, env.password)) return false;

  const fp = fingerprint(env.email, env.password);
  if (await alreadyUsed(fp)) return false;

  const db = await getDb();
  const existing = (await db.select().from(users).where(eq(users.email, env.email)).limit(1))[0];
  if (existing && existing.role !== "ceo") return false; // never turn a sales account into a CEO

  const passwordHash = await hashPassword(env.password);
  const at = new Date().toISOString();
  let targetUserId: string;
  let action: "password_reset" | "ceo_created";
  if (existing) {
    targetUserId = existing.id;
    action = "password_reset";
    await db.update(users).set({ passwordHash, active: true }).where(eq(users.id, existing.id));
  } else {
    targetUserId = randomUUID();
    action = "ceo_created";
    await db.insert(users).values({
      id: targetUserId,
      email: env.email,
      name: "Chief Executive",
      role: "ceo",
      ownerId: null,
      passwordHash,
      active: true,
      createdAt: at,
    });
  }
  // Written directly (not via logEvent, which swallows errors): this row is what makes the password single-use.
  await db.insert(auditEvents).values({
    at,
    userId: targetUserId,
    type: action === "ceo_created" ? "user_created" : "user_updated",
    detail: { via: "recovery", action, targetUserId, email: env.email, recoveryFingerprint: fp },
    ip,
  });
  if (action === "ceo_created") {
    // The single-use check looks for user_updated rows; record one for the created account too.
    await db.insert(auditEvents).values({
      at,
      userId: targetUserId,
      type: "user_updated",
      detail: { via: "recovery", action, targetUserId, email: env.email, recoveryFingerprint: fp },
      ip,
    });
  }
  return true;
}
