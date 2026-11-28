import "server-only";

// First-run CEO account on a fresh deployment (e.g. Vercel), where nobody can run scripts/seed-users.ts.
// Creates the CEO from SEED_CEO_EMAIL / SEED_CEO_PASSWORD only while the database has NO CEO at all,
// so changing those variables later can never add or reset an account.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { users } from "../db/schema";
import { logEvent } from "../audit";
import { hashPassword, passwordPolicyError } from "./password";

export async function bootstrapCeoIfNeeded(email: string): Promise<boolean> {
  const seedEmail = process.env.SEED_CEO_EMAIL?.trim().toLowerCase();
  const seedPassword = process.env.SEED_CEO_PASSWORD;
  if (!seedEmail || !seedPassword || email !== seedEmail) return false;
  if (passwordPolicyError(seedPassword)) return false;

  const db = await getDb();
  const anyCeo = await db.select({ id: users.id }).from(users).where(eq(users.role, "ceo")).limit(1);
  if (anyCeo.length) return false;

  const id = randomUUID();
  await db
    .insert(users)
    .values({
      id,
      email: seedEmail,
      name: process.env.SEED_CEO_NAME?.trim() || "Chief Executive",
      role: "ceo",
      ownerId: null,
      passwordHash: await hashPassword(seedPassword),
      active: true,
      createdAt: new Date().toISOString(),
    })
    .onConflictDoNothing();
  await logEvent({ userId: id, type: "user_created", detail: { email: seedEmail, role: "ceo", via: "bootstrap" } });
  return true;
}
