import "server-only";

import { z } from "zod";
import { logEvent } from "../audit";
import { authenticate } from "./authenticate";
import { safeNext, type Portal } from "./constants";
import { takeIpAttempt } from "./lockout";
import { createSession } from "./session";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
  next: z.string().max(512).optional(),
});

export type LoginOutcome =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string; code: "invalid" | "locked" | "throttled" | "bad_request"; retryAfterSeconds?: number };

export const NEUTRAL_ERROR = "Incorrect email or password.";

function minutes(seconds: number) {
  const m = Math.max(1, Math.ceil(seconds / 60));
  return `${m} minute${m === 1 ? "" : "s"}`;
}

/** Validate, throttle, authenticate at `portal`, and set that door's cookie on success. */
export async function performLogin(
  portal: Portal,
  raw: { email?: unknown; password?: unknown; next?: unknown },
  ip: string | null,
): Promise<LoginOutcome> {
  const parsed = loginSchema.safeParse({
    email: typeof raw.email === "string" ? raw.email : "",
    password: typeof raw.password === "string" ? raw.password : "",
    next: typeof raw.next === "string" && raw.next ? raw.next : undefined,
  });
  if (!parsed.success) return { ok: false, code: "bad_request", error: "Enter your work email and password." };

  if (!takeIpAttempt(ip)) {
    await logEvent({ type: "login_failed", detail: { email: parsed.data.email, portal, reason: "ip_throttled" }, ip });
    return { ok: false, code: "throttled", error: "Too many sign-in attempts from this network. Try again in 15 minutes." };
  }

  const res = await authenticate({ email: parsed.data.email, password: parsed.data.password, portal, ip });
  if (!res.ok) {
    if (res.error === "locked") {
      return {
        ok: false,
        code: "locked",
        retryAfterSeconds: res.retryAfterSeconds,
        error: `Too many failed attempts. Sign-in is paused for this account; try again in ${minutes(res.retryAfterSeconds ?? 900)}.`,
      };
    }
    return { ok: false, code: "invalid", error: NEUTRAL_ERROR };
  }

  await createSession(res.user, portal, res.passwordHash);
  return { ok: true, redirectTo: safeNext(portal, parsed.data.next) };
}
