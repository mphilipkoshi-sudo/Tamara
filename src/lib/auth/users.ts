import "server-only";

// User management for the CEO's Users page. Every function checks the actor is the CEO.
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Role, SessionUser } from "../contracts";
import { logEvent } from "../audit";
import { getDb } from "../db/client";
import { owners, users } from "../db/schema";
import { generatePassword, hashPassword, passwordPolicyError } from "./password";

export interface ManagedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  ownerId: string | null;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export class UserAdminError extends Error {
  constructor(
    message: string,
    public code: "forbidden" | "not_found" | "conflict" | "invalid" | "last_ceo",
  ) {
    super(message);
    this.name = "UserAdminError";
  }
}

function assertCeo(actor: SessionUser) {
  if (actor.role !== "ceo") {
    void logEvent({ userId: actor.id, type: "access_denied", detail: { resource: "users" } });
    throw new UserAdminError("Only the CEO can manage users.", "forbidden");
  }
}

const columns = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  ownerId: users.ownerId,
  active: users.active,
  createdAt: users.createdAt,
  lastLoginAt: users.lastLoginAt,
};

const emailSchema = z.string().trim().toLowerCase().email().max(254);
const nameSchema = z.string().trim().min(1).max(120);
const roleSchema = z.enum(["ceo", "sales"]);
const ownerSchema = z
  .string()
  .trim()
  .regex(/^OWN-\d{3}$/, "CRM owner ids look like OWN-101")
  .nullable();

function parse<T>(schema: z.ZodType<T>, v: unknown, field: string): T {
  const r = schema.safeParse(v);
  if (!r.success) throw new UserAdminError(`Invalid ${field}.`, "invalid");
  return r.data;
}

async function getRow(id: string) {
  const db = await getDb();
  const row = (await db.select(columns).from(users).where(eq(users.id, id)).limit(1))[0];
  if (!row) throw new UserAdminError("User not found.", "not_found");
  return row as ManagedUser;
}

async function assertOwnerExists(ownerId: string | null) {
  if (!ownerId) return;
  const db = await getDb();
  const ownerCount = await db.select({ n: sql<number>`count(*)` }).from(owners);
  if (!ownerCount[0]?.n) return; // CRM not synced yet: accept the id format alone.
  const found = await db.select({ id: owners.id }).from(owners).where(eq(owners.id, ownerId)).limit(1);
  if (!found.length) throw new UserAdminError(`CRM owner ${ownerId} does not exist.`, "invalid");
}

async function activeCeoCount(excludeId?: string): Promise<number> {
  const db = await getDb();
  const r = await db
    .select({ n: sql<number>`count(*)` })
    .from(users)
    .where(and(eq(users.role, "ceo"), eq(users.active, true), excludeId ? ne(users.id, excludeId) : undefined));
  return Number(r[0]?.n ?? 0);
}

export async function listUsers(actor: SessionUser): Promise<ManagedUser[]> {
  assertCeo(actor);
  const db = await getDb();
  return (await db.select(columns).from(users).orderBy(asc(users.role), asc(users.name))) as ManagedUser[];
}

/**
 * Create a user. If `password` is omitted a random one is generated and returned ONCE in
 * `temporaryPassword` (show it to the CEO, never store or log it).
 */
export async function createUser(
  actor: SessionUser,
  input: { email: string; name: string; role: Role; ownerId?: string | null; password?: string },
): Promise<{ user: ManagedUser; temporaryPassword: string | null }> {
  assertCeo(actor);
  const email = parse(emailSchema, input.email, "email");
  const name = parse(nameSchema, input.name, "name");
  const role = parse(roleSchema, input.role, "role");
  const ownerId = role === "sales" ? parse(ownerSchema, input.ownerId ?? null, "CRM owner") : null;
  await assertOwnerExists(ownerId);

  let temporaryPassword: string | null = null;
  let password = input.password;
  if (password) {
    const err = passwordPolicyError(password);
    if (err) throw new UserAdminError(err, "invalid");
  } else {
    password = temporaryPassword = generatePassword();
  }

  const db = await getDb();
  const exists = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (exists.length) throw new UserAdminError("A user with this email already exists.", "conflict");

  const id = randomUUID();
  await db.insert(users).values({
    id,
    email,
    name,
    role,
    ownerId,
    passwordHash: await hashPassword(password),
    active: true,
    createdAt: new Date().toISOString(),
  });
  await logEvent({ userId: actor.id, type: "user_created", detail: { targetUserId: id, email, role, ownerId } });
  return { user: await getRow(id), temporaryPassword };
}

/** Update name / email / role / CRM owner. Changing the role signs the user out (sessions check the role). */
export async function updateUser(
  actor: SessionUser,
  id: string,
  patch: { name?: string; email?: string; role?: Role; ownerId?: string | null },
): Promise<ManagedUser> {
  assertCeo(actor);
  const current = await getRow(id);
  const next: Partial<typeof users.$inferInsert> = {};
  if (patch.name !== undefined) next.name = parse(nameSchema, patch.name, "name");
  if (patch.email !== undefined) {
    next.email = parse(emailSchema, patch.email, "email");
    if (next.email !== current.email) {
      const db = await getDb();
      const clash = await db.select({ id: users.id }).from(users).where(eq(users.email, next.email)).limit(1);
      if (clash.length) throw new UserAdminError("A user with this email already exists.", "conflict");
    }
  }
  const role = patch.role !== undefined ? parse(roleSchema, patch.role, "role") : current.role;
  if (role !== current.role) {
    if (current.role === "ceo" && (await activeCeoCount(id)) === 0)
      throw new UserAdminError("You cannot remove the last active CEO.", "last_ceo");
    next.role = role;
  }
  if (role === "ceo") next.ownerId = null;
  else if (patch.ownerId !== undefined) {
    next.ownerId = parse(ownerSchema, patch.ownerId, "CRM owner");
    await assertOwnerExists(next.ownerId ?? null);
  }
  if (Object.keys(next).length) {
    const db = await getDb();
    await db.update(users).set(next).where(eq(users.id, id));
    await logEvent({
      userId: actor.id,
      type: "user_updated",
      detail: { targetUserId: id, changes: Object.keys(next), ...(next.role ? { role: next.role } : {}) },
    });
  }
  return getRow(id);
}

/** Activate / deactivate. Deactivation takes effect on the user's next request. */
export async function setActive(actor: SessionUser, id: string, active: boolean): Promise<ManagedUser> {
  assertCeo(actor);
  const current = await getRow(id);
  if (!active && current.role === "ceo" && (await activeCeoCount(id)) === 0)
    throw new UserAdminError("You cannot deactivate the last active CEO.", "last_ceo");
  if (current.active !== active) {
    const db = await getDb();
    await db.update(users).set({ active }).where(eq(users.id, id));
    await logEvent({ userId: actor.id, type: "user_updated", detail: { targetUserId: id, changes: ["active"], active } });
  }
  return getRow(id);
}

/**
 * Set a new password (or generate one, returned once). All the user's existing sessions stop working,
 * because the session version is derived from the password hash.
 */
export async function resetPassword(
  actor: SessionUser,
  id: string,
  newPassword?: string,
): Promise<{ user: ManagedUser; temporaryPassword: string | null }> {
  assertCeo(actor);
  await getRow(id);
  let temporaryPassword: string | null = null;
  let password = newPassword;
  if (password) {
    const err = passwordPolicyError(password);
    if (err) throw new UserAdminError(err, "invalid");
  } else {
    password = temporaryPassword = generatePassword();
  }
  const db = await getDb();
  await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, id));
  await logEvent({ userId: actor.id, type: "user_updated", detail: { targetUserId: id, changes: ["password"] } });
  return { user: await getRow(id), temporaryPassword };
}
