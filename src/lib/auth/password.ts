import "server-only";

import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import { MIN_PASSWORD_LENGTH } from "./constants";

export const BCRYPT_COST = 12;

/** Hash a password with bcrypt (cost 12). */
export async function hashPassword(password: string): Promise<string> {
  if (typeof password !== "string" || password.length === 0) throw new Error("Password required");
  // bcrypt only uses the first 72 bytes; reject longer input rather than silently truncating.
  if (new TextEncoder().encode(password).length > 72) throw new Error("Password is too long (max 72 bytes)");
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (typeof password !== "string" || typeof hash !== "string" || !hash) return false;
  if (new TextEncoder().encode(password).length > 72) return false;
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

// A real cost-12 hash of a random throwaway value, computed once per process. Used to spend the same time
// on unknown emails as on known ones, so response timing does not reveal which emails have accounts.
let dummyHash: Promise<string> | null = null;
export function getDummyHash(): Promise<string> {
  if (!dummyHash) dummyHash = bcrypt.hash(`dummy-${randomInt(1e9)}-${Date.now()}`, BCRYPT_COST);
  return dummyHash;
}

/** Returns an error message, or null when the password is acceptable for a new/reset password. */
export function passwordPolicyError(password: string): string | null {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH)
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (new TextEncoder().encode(password).length > 72) return "Password is too long (max 72 bytes).";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return "Password must contain letters and numbers.";
  return null;
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** Random password, 20 chars from an unambiguous alphabet (~115 bits), grouped for readability. */
export function generatePassword(): string {
  let s = "";
  for (let i = 0; i < 20; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  // Guarantee letters + digits for the policy.
  s = s.slice(0, 18) + ALPHABET[randomInt(24)] + String(2 + randomInt(8));
  return `${s.slice(0, 5)}-${s.slice(5, 10)}-${s.slice(10, 15)}-${s.slice(15)}`;
}
