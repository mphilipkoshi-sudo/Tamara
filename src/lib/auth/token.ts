import "server-only";

// Session JWTs (HS256). Edge-safe: used by the middleware and the server. No filesystem access here.
import { jwtVerify } from "jose/jwt/verify";
import { SignJWT } from "jose/jwt/sign";
import * as joseErrors from "jose/errors";
import type { Role } from "../contracts";
import { JWT_ISSUER, jwtAudience, SESSION_TTL_SECONDS, type Portal } from "./constants";

export interface SessionClaims {
  /** users.id */
  sub: string;
  role: Role;
  portal: Portal;
  /** Session version: fingerprint of the password hash. A password reset invalidates older sessions. */
  sv: string;
  iat: number;
  exp: number;
}

const MIN_SECRET_LENGTH = 32;

/**
 * SESSION_SECRET from the environment as a key, or null when unset.
 * Throws when it is set but too short: a weak secret is a configuration error, not a fallback case.
 */
export function secretKeyFromEnv(): Uint8Array | null {
  const s = process.env.SESSION_SECRET;
  if (!s) return null;
  if (s.length < MIN_SECRET_LENGTH) throw new Error(`SESSION_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
  return new TextEncoder().encode(s);
}

export async function signSession(
  input: { userId: string; role: Role; portal: Portal; sv: string },
  key: Uint8Array,
  opts: { nowSeconds?: number; ttlSeconds?: number } = {},
): Promise<string> {
  const now = opts.nowSeconds ?? Math.floor(Date.now() / 1000);
  return new SignJWT({ role: input.role, portal: input.portal, sv: input.sv })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(input.userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(jwtAudience(input.portal))
    .setIssuedAt(now)
    .setExpirationTime(now + (opts.ttlSeconds ?? SESSION_TTL_SECONDS))
    .sign(key);
}

/**
 * Verify signature, algorithm, issuer, audience (the door) and expiry. Returns null on any failure.
 * `currentDate` is for tests.
 */
export async function verifySession(
  token: string | undefined | null,
  key: Uint8Array,
  portal: Portal,
  opts: { currentDate?: Date } = {},
): Promise<SessionClaims | null> {
  if (!token || token.length > 4096) return null;
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: jwtAudience(portal),
      currentDate: opts.currentDate,
    });
    const { sub, role, portal: p, sv, iat, exp } = payload as Record<string, unknown>;
    if (typeof sub !== "string" || (role !== "ceo" && role !== "sales") || p !== portal) return null;
    if (typeof sv !== "string" || typeof iat !== "number" || typeof exp !== "number") return null;
    return { sub, role, portal, sv, iat, exp };
  } catch (err) {
    if (err instanceof joseErrors.JOSEError || err instanceof TypeError) return null;
    return null;
  }
}

/** Session version from a password hash (SHA-256, first 16 hex chars). */
export async function sessionVersion(passwordHash: string): Promise<string> {
  const data = new TextEncoder().encode(`sv1:${passwordHash}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}
