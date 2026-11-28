import "server-only";

// Cookie sessions and guards for pages, layouts, server actions and route handlers.
import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Role, SessionUser } from "../contracts";
import { logEvent } from "../audit";
import { getDb } from "../db/client";
import { users } from "../db/schema";
import { LOGIN_PATH, PORTAL_ROLE, SESSION_COOKIE, SESSION_TTL_SECONDS, type Portal } from "./constants";
import { getSessionKey } from "./secret";
import { sessionVersion, signSession, verifySession } from "./token";

export interface AuthenticatedUser extends SessionUser {
  /** The door this session was opened at. */
  portal: Portal;
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
    priority: "high" as const,
  };
}

/** Issue the session cookie for `portal`. Call after `authenticate()` succeeded at that door. */
export async function createSession(user: SessionUser, portal: Portal, passwordHash: string): Promise<void> {
  if (user.role !== PORTAL_ROLE[portal]) throw new Error("Role does not match the door");
  const token = await signSession(
    { userId: user.id, role: user.role, portal, sv: await sessionVersion(passwordHash) },
    getSessionKey(),
  );
  (await cookies()).set(SESSION_COOKIE[portal], token, cookieOptions(SESSION_TTL_SECONDS));
}

export async function clearSession(portal: Portal): Promise<void> {
  (await cookies()).set(SESSION_COOKIE[portal], "", { ...cookieOptions(0), expires: new Date(0) });
}

/**
 * Verify one door's cookie and re-check the user against the DB (exists, active, same role, password not
 * changed since the session was issued). Cached per request.
 */
const userFromPortal = cache(async (portal: Portal): Promise<AuthenticatedUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE[portal])?.value;
  if (!token) return null;
  const claims = await verifySession(token, getSessionKey(), portal);
  if (!claims || claims.role !== PORTAL_ROLE[portal]) return null;

  const db = await getDb();
  const row = (
    await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        ownerId: users.ownerId,
        active: users.active,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(eq(users.id, claims.sub))
      .limit(1)
  )[0];
  if (!row || !row.active || row.role !== claims.role) return null;
  if ((await sessionVersion(row.passwordHash)) !== claims.sv) return null;
  return { id: row.id, email: row.email, name: row.name, role: row.role, ownerId: row.ownerId ?? null, portal };
});

/** Which cookies a guard accepts, in order. The sales area also accepts the CEO's session (preview). */
function portalsFor(roles: readonly Role[], portal?: Portal): Portal[] {
  if (portal) return [portal];
  if (roles.includes("sales")) return roles.includes("ceo") ? ["sales", "ceo"] : ["sales"];
  return ["ceo"];
}

/**
 * The signed-in user, or null. With `portal`, only that door's session counts; without it the CEO session is
 * tried first, then the sales session.
 */
export async function getCurrentUser(portal?: Portal): Promise<AuthenticatedUser | null> {
  for (const p of portal ? [portal] : (["ceo", "sales"] as Portal[])) {
    const u = await userFromPortal(p);
    if (u) return u;
  }
  return null;
}

async function resolve(roles: readonly Role[], portal?: Portal) {
  for (const p of portalsFor(roles, portal)) {
    const u = await userFromPortal(p);
    if (u) return u;
  }
  return null;
}

async function currentPath(): Promise<string | null> {
  const h = await headers();
  // Set by src/middleware.ts for guarded paths.
  const p = h.get("x-tamra-path");
  return p && p.startsWith("/") && !p.startsWith("//") ? p : null;
}

/**
 * Page/layout guard. Redirects to the right sign-in page when there is no valid session for these roles.
 * `requireUser(["ceo"])` reads only the CEO cookie; `requireUser(["sales", "ceo"])` the sales cookie, then the CEO's.
 */
export async function requireUser(roles: Role[], opts: { portal?: Portal } = {}): Promise<AuthenticatedUser> {
  const user = await resolve(roles, opts.portal);
  if (user && roles.includes(user.role)) return user;
  const door: Portal = opts.portal ?? (roles.includes("sales") ? "sales" : "ceo");
  const next = await currentPath();
  redirect(next ? `${LOGIN_PATH[door]}?next=${encodeURIComponent(next)}` : LOGIN_PATH[door]);
}

function json(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

/**
 * Route-handler guard. Returns the user, or a 401/403 JSON Response to return as-is:
 *   const user = await requireApiUser(["ceo"]); if (user instanceof Response) return user;
 */
export async function requireApiUser(roles: Role[], opts: { portal?: Portal } = {}): Promise<AuthenticatedUser | Response> {
  const user = await resolve(roles, opts.portal);
  if (user && roles.includes(user.role)) return user;
  if (!user) {
    // Signed in at a door these roles do not use? Then it is a 403, not a 401.
    const other = await getCurrentUser();
    if (other) {
      await logEvent({ userId: other.id, type: "access_denied", detail: { roles, path: await currentPath() } });
      return json(403, "forbidden");
    }
    return json(401, "unauthorized");
  }
  await logEvent({ userId: user.id, type: "access_denied", detail: { roles, path: await currentPath() } });
  return json(403, "forbidden");
}

/** Client IP from proxy headers (Vercel sets x-forwarded-for / x-real-ip). */
export function clientIp(h: Headers): string | null {
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim() || null;
  return h.get("x-real-ip");
}
