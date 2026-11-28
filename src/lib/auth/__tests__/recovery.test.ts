// Run: npx vitest run src/lib/auth/__tests__/recovery.test.ts
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const dir = mkdtempSync(path.join(tmpdir(), "tamra-recovery-test-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
process.env.SESSION_SECRET = "test-secret-0123456789-abcdefghijklmnop";

const { authenticate } = await import("../authenticate");
const { getRecoveryStatus } = await import("../recovery");
const { hashPassword } = await import("../password");
const { getDb } = await import("../../db/client");
const { users, auditEvents } = await import("../../db/schema");
const { eq } = await import("drizzle-orm");

afterAll(() => rmSync(dir, { recursive: true, force: true }));

const CEO = "boss@example.com";
const OLD = "Old-password-123";
const NEW = "Recovered-pass-456";

async function seed() {
  const db = await getDb();
  await db.delete(auditEvents);
  await db.delete(users);
  await db.insert(users).values([
    { id: "ceo-1", email: CEO, name: "Boss", role: "ceo", ownerId: null, passwordHash: await hashPassword(OLD), active: false, createdAt: "2026-01-01T00:00:00Z" },
    { id: "sales-1", email: "rep@example.com", name: "Rep", role: "sales", ownerId: "OWN-101", passwordHash: await hashPassword(OLD), active: true, createdAt: "2026-01-01T00:00:00Z" },
  ]);
}

const login = (email: string, password: string, portal: "ceo" | "sales" = "ceo") => authenticate({ email, password, portal });

describe("CEO recovery", () => {
  beforeEach(async () => {
    delete process.env.RECOVER_CEO_EMAIL;
    delete process.env.RECOVER_CEO_PASSWORD;
    await seed();
  });

  it("does nothing when not configured", async () => {
    expect((await login(CEO, NEW)).ok).toBe(false);
    expect(await getRecoveryStatus()).toEqual({ active: false });
  });

  it("resets and reactivates the CEO with the configured credentials, once", async () => {
    process.env.RECOVER_CEO_EMAIL = " Boss@Example.com ";
    process.env.RECOVER_CEO_PASSWORD = NEW;
    expect((await login(CEO, "wrong-but-long-1")).ok).toBe(false); // wrong password: no reset
    const r = await login(CEO, NEW);
    expect(r.ok).toBe(true);
    expect((await login(CEO, OLD)).ok).toBe(false); // old password no longer works
    expect(await getRecoveryStatus()).toMatchObject({ active: true, used: true, problem: null });

    // The CEO changes the password afterwards; the same recovery password must not reset it again.
    const db = await getDb();
    await db.update(users).set({ passwordHash: await hashPassword("Changed-after-789") }).where(eq(users.id, "ceo-1"));
    expect((await login(CEO, NEW)).ok).toBe(false);
    expect((await login(CEO, "Changed-after-789")).ok).toBe(true);
  });

  it("lifts a lockout for the exact recovery credentials", async () => {
    for (let i = 0; i < 6; i++) await login(CEO, `bad-password-${i}x`);
    expect(await login(CEO, OLD)).toMatchObject({ ok: false, error: "locked" });
    process.env.RECOVER_CEO_EMAIL = CEO;
    process.env.RECOVER_CEO_PASSWORD = NEW;
    expect((await login(CEO, NEW)).ok).toBe(true);
  });

  it("creates a new CEO when the email is unknown (forgotten email)", async () => {
    process.env.RECOVER_CEO_EMAIL = "new.boss@example.com";
    process.env.RECOVER_CEO_PASSWORD = NEW;
    const r = await login("new.boss@example.com", NEW);
    expect(r.ok && r.user.role).toBe("ceo");
  });

  it("never touches a sales account and never works at the sales door", async () => {
    process.env.RECOVER_CEO_EMAIL = "rep@example.com";
    process.env.RECOVER_CEO_PASSWORD = NEW;
    expect((await login("rep@example.com", NEW)).ok).toBe(false);
    expect((await login("rep@example.com", NEW, "sales")).ok).toBe(false);
    const db = await getDb();
    const rep = (await db.select().from(users).where(eq(users.id, "sales-1")))[0];
    expect(rep.role).toBe("sales");
  });

  it("ignores a weak recovery password and reports why", async () => {
    process.env.RECOVER_CEO_EMAIL = CEO;
    process.env.RECOVER_CEO_PASSWORD = "short1";
    expect((await login(CEO, "short1")).ok).toBe(false);
    expect(await getRecoveryStatus()).toMatchObject({ active: true, problem: expect.stringContaining("12") });
  });
});
