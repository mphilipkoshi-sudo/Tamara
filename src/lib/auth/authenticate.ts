import "server-only";

// Credential check for one door. No cookies or Next.js APIs here, so it is unit-testable.
import { eq } from "drizzle-orm";
import type { SessionUser } from "../contracts";
import { logEvent } from "../audit";
import { getDb } from "../db/client";
import { users } from "../db/schema";
import { PORTAL_ROLE, type Portal } from "./constants";
import { getLockState } from "./lockout";
import { bootstrapCeoIfNeeded } from "./bootstrap";
import { applyCeoRecoveryIfRequested } from "./recovery";
import { getDummyHash, verifyPassword } from "./password";

export type AuthFailure = "invalid" | "locked";

export type AuthResult =
  | { ok: true; user: SessionUser; passwordHash: string }
  | { ok: false; error: AuthFailure; retryAfterSeconds?: number };

/**
 * Check email + password at a door. Every failure is the same neutral `invalid` to the caller
 * (unknown email, wrong password, inactive account, wrong door), except `locked`.
 * Logs `login` / `login_failed` (detail: email, portal, reason) and updates last_login_at on success.
 */
export async function authenticate(input: {
  email: string;
  password: string;
  portal: Portal;
  ip?: string | null;
  now?: Date;
}): Promise<AuthResult> {
  const now = input.now ?? new Date();
  const email = input.email.trim().toLowerCase();
  const { portal } = input;
  const ip = input.ip ?? null;
  const fail = (reason: string, userId: string | null = null) =>
    logEvent({ userId, type: "login_failed", detail: { email, portal, reason }, ip, at: now.toISOString() });

  // Owner-configured recovery (RECOVER_CEO_*): exact, single-use credentials; also lifts a lockout.
  const recovered = portal === "ceo" && (await applyCeoRecoveryIfRequested(email, input.password, ip));

  const lock = recovered ? { locked: false as const, lockedUntil: null } : await getLockState(email, now);
  if (lock.locked) {
    await fail("locked");
    const retry = lock.lockedUntil ? Math.max(1, Math.ceil((Date.parse(lock.lockedUntil) - now.getTime()) / 1000)) : 900;
    return { ok: false, error: "locked", retryAfterSeconds: retry };
  }

  if (portal === "ceo") await bootstrapCeoIfNeeded(email);

  const db = await getDb();
  const row = (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];

  // Always run one bcrypt compare so unknown emails cost the same time as known ones.
  const passwordOk = await verifyPassword(input.password, row?.passwordHash ?? (await getDummyHash()));

  if (!row) {
    await fail("unknown_email");
    return { ok: false, error: "invalid" };
  }
  if (!passwordOk) {
    await fail("bad_password", row.id);
    return { ok: false, error: "invalid" };
  }
  if (!row.active) {
    await fail("inactive", row.id);
    return { ok: false, error: "invalid" };
  }
  if (row.role !== PORTAL_ROLE[portal]) {
    // A sales account at the CEO door, or the CEO at the sales door.
    await fail("wrong_door", row.id);
    return { ok: false, error: "invalid" };
  }

  await db.update(users).set({ lastLoginAt: now.toISOString() }).where(eq(users.id, row.id));
  await logEvent({ userId: row.id, type: "login", detail: { email, portal }, ip, at: now.toISOString() });

  return {
    ok: true,
    passwordHash: row.passwordHash,
    user: { id: row.id, email: row.email, name: row.name, role: row.role, ownerId: row.ownerId ?? null },
  };
}
