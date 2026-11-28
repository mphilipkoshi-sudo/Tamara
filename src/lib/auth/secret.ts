import "server-only";

// Node-only: resolves the session signing key. Not imported by the middleware (no fs on the edge).
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { secretKeyFromEnv } from "./token";

let cached: Uint8Array | null = null;

/** Dev-only secret file (gitignored). */
export const DEV_SECRET_FILE = path.join(process.cwd(), ".local", "session-secret");

/**
 * The HS256 key for session cookies.
 * - SESSION_SECRET (32+ chars) when set. Required in production.
 * - In development only: a random secret generated once and kept in .local/session-secret.
 */
export function getSessionKey(): Uint8Array {
  if (cached) return cached;
  const fromEnv = secretKeyFromEnv();
  if (fromEnv) return (cached = fromEnv);
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET is not set. It is required in production (32+ random characters).");
  }
  let secret = "";
  if (existsSync(DEV_SECRET_FILE)) secret = readFileSync(DEV_SECRET_FILE, "utf8").trim();
  if (secret.length < 32) {
    secret = randomBytes(48).toString("base64url");
    mkdirSync(path.dirname(DEV_SECRET_FILE), { recursive: true });
    writeFileSync(DEV_SECRET_FILE, secret + "\n", { mode: 0o600 });
    try {
      chmodSync(DEV_SECRET_FILE, 0o600);
    } catch {
      /* best effort */
    }
  }
  return (cached = new TextEncoder().encode(secret));
}

/** For tests. */
export function _resetSessionKeyCache() {
  cached = null;
}
