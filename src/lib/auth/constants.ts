// Auth constants shared by the middleware (edge) and the server. No secrets here.
import type { Role } from "../contracts";

/** The two sign-in doors. Each has its own cookie, so a session at one door never opens the other. */
export type Portal = "ceo" | "sales";

export const PORTALS: readonly Portal[] = ["ceo", "sales"];

export const SESSION_COOKIE: Record<Portal, string> = {
  ceo: "tamra_ceo",
  sales: "tamra_sales",
};

/** The only role that may hold a session at each door. */
export const PORTAL_ROLE: Record<Portal, Role> = {
  ceo: "ceo",
  sales: "sales",
};

export const LOGIN_PATH: Record<Portal, string> = {
  ceo: "/ceo/login",
  sales: "/sales/login",
};

export const HOME_PATH: Record<Portal, string> = {
  ceo: "/ceo",
  sales: "/sales",
};

/** Session lifetime: 8 hours. */
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

export const JWT_ISSUER = "tamra-dashboard";
export const jwtAudience = (portal: Portal) => `tamra:${portal}`;

/** Lockout: this many failed sign-ins for one email inside the window locks that email for the window. */
export const LOCKOUT_MAX_FAILURES = 5;
export const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

/** Best-effort per-IP throttle (per server instance) on top of the per-email lockout. */
export const IP_MAX_ATTEMPTS = 30;
export const IP_WINDOW_MS = 15 * 60 * 1000;

/** Minimum length for passwords set through user management. */
export const MIN_PASSWORD_LENGTH = 12;

export function isPortal(v: unknown): v is Portal {
  return v === "ceo" || v === "sales";
}

/**
 * Only allow redirects back into the same portal (no open redirects, no protocol-relative URLs).
 * Returns the portal home when `next` is missing or unsafe.
 */
export function safeNext(portal: Portal, next: unknown): string {
  const home = HOME_PATH[portal];
  if (typeof next !== "string" || next.length === 0 || next.length > 512) return home;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return home;
  if (/[\u0000-\u001f]/.test(next)) return home;
  if (next.startsWith(LOGIN_PATH[portal])) return home;
  if (next === home || next.startsWith(home + "/") || next.startsWith(home + "?")) return next;
  return home;
}
