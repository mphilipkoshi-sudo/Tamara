// Run: npx vitest run src/lib/auth
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const dir = mkdtempSync(path.join(tmpdir(), "tamra-auth-test-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
process.env.SESSION_SECRET = "test-secret-0123456789-abcdefghijklmnop";

const { hashPassword, verifyPassword, BCRYPT_COST, passwordPolicyError, generatePassword } = await import("../password");
const { signSession, verifySession, sessionVersion, secretKeyFromEnv } = await import("../token");
const { computeLockState } = await import("../lockout");
const { authenticate } = await import("../authenticate");
const { safeNext, LOCKOUT_WINDOW_MS } = await import("../constants");
const { getDb } = await import("../../db/client");
const { users, auditEvents } = await import("../../db/schema");

const key = secretKeyFromEnv()!;

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("password hashing", () => {
  it("hashes with bcrypt cost 12 and verifies", async () => {
    const h = await hashPassword("correct horse 42");
    expect(h).toMatch(/^\$2[aby]\$12\$/);
    expect(BCRYPT_COST).toBe(12);
    expect(await verifyPassword("correct horse 42", h)).toBe(true);
    expect(await verifyPassword("correct horse 43", h)).toBe(false);
    expect(await verifyPassword("", h)).toBe(false);
    expect(await verifyPassword("x", "not-a-hash")).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same-password-1")).not.toBe(await hashPassword("same-password-1"));
  });

  it("rejects passwords over bcrypt's 72-byte limit instead of truncating", async () => {
    await expect(hashPassword("a".repeat(73))).rejects.toThrow();
  });

  it("generated passwords meet the policy", () => {
    for (let i = 0; i < 50; i++) expect(passwordPolicyError(generatePassword())).toBeNull();
    expect(passwordPolicyError("short1")).not.toBeNull();
    expect(passwordPolicyError("onlyletterslong")).not.toBeNull();
  });
});

describe("session JWT", () => {
  const input = { userId: "u-1", role: "ceo" as const, portal: "ceo" as const, sv: "abcd1234abcd1234" };

  it("round-trips", async () => {
    const t = await signSession(input, key);
    const c = await verifySession(t, key, "ceo");
    expect(c).toMatchObject({ sub: "u-1", role: "ceo", portal: "ceo", sv: input.sv });
    expect(c!.exp - c!.iat).toBe(8 * 60 * 60);
  });

  it("rejects a tampered payload", async () => {
    const t = await signSession(input, key);
    const [h, p, s] = t.split(".");
    const claims = JSON.parse(Buffer.from(p, "base64url").toString());
    claims.role = "ceo";
    claims.sub = "someone-else";
    const forged = `${h}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${s}`;
    expect(await verifySession(forged, key, "ceo")).toBeNull();
  });

  it("rejects a tampered signature, a wrong key, alg=none and garbage", async () => {
    const t = await signSession(input, key);
    const flipped = t.slice(0, -2) + (t.endsWith("AA") ? "BB" : "AA");
    expect(await verifySession(flipped, key, "ceo")).toBeNull();
    expect(await verifySession(t, new TextEncoder().encode("another-secret-0123456789-abcdefgh"), "ceo")).toBeNull();
    const [, p] = t.split(".");
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url")}.${p}.`;
    expect(await verifySession(none, key, "ceo")).toBeNull();
    expect(await verifySession("not.a.jwt", key, "ceo")).toBeNull();
    expect(await verifySession("", key, "ceo")).toBeNull();
  });

  it("is bound to its door: a CEO token does not open the sales door and vice versa", async () => {
    const ceo = await signSession(input, key);
    expect(await verifySession(ceo, key, "sales")).toBeNull();
    const sales = await signSession({ ...input, role: "sales", portal: "sales" }, key);
    expect(await verifySession(sales, key, "ceo")).toBeNull();
    expect(await verifySession(sales, key, "sales")).not.toBeNull();
  });

  it("expires after 8 hours", async () => {
    const now = Math.floor(Date.now() / 1000);
    const t = await signSession(input, key, { nowSeconds: now });
    expect(await verifySession(t, key, "ceo", { currentDate: new Date((now + 8 * 3600 - 60) * 1000) })).not.toBeNull();
    expect(await verifySession(t, key, "ceo", { currentDate: new Date((now + 8 * 3600 + 60) * 1000) })).toBeNull();
  });

  it("session version changes when the password hash changes", async () => {
    expect(await sessionVersion("hash-a")).not.toBe(await sessionVersion("hash-b"));
    expect(await sessionVersion("hash-a")).toBe(await sessionVersion("hash-a"));
  });
});

describe("safeNext", () => {
  it("only allows paths inside the same portal", () => {
    expect(safeNext("ceo", "/ceo/finance?range=ytd")).toBe("/ceo/finance?range=ytd");
    expect(safeNext("ceo", "/sales")).toBe("/ceo");
    expect(safeNext("ceo", "//evil.example/ceo")).toBe("/ceo");
    expect(safeNext("ceo", "https://evil.example")).toBe("/ceo");
    expect(safeNext("ceo", "/ceo/login")).toBe("/ceo");
    expect(safeNext("sales", "/salesforce")).toBe("/sales");
    expect(safeNext("sales", "/sales/deals")).toBe("/sales/deals");
  });
});

describe("lock computation", () => {
  const now = new Date("2026-11-28T10:00:00.000Z");
  const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();

  it("locks at 5 failures within 15 minutes and unlocks when the 5th-most-recent ages out", () => {
    expect(computeLockState([ago(1), ago(2), ago(3), ago(4)], null, now).locked).toBe(false);
    const s = computeLockState([ago(1), ago(2), ago(3), ago(4), ago(10)], null, now);
    expect(s.locked).toBe(true);
    expect(s.lockedUntil).toBe(new Date(now.getTime() - 10 * 60_000 + LOCKOUT_WINDOW_MS).toISOString());
    expect(computeLockState([ago(1), ago(2), ago(3), ago(4), ago(16)], null, now).locked).toBe(false);
  });

  it("a successful sign-in resets the count", () => {
    expect(computeLockState([ago(5), ago(6), ago(7), ago(8), ago(9)], ago(1), now).locked).toBe(false);
    expect(computeLockState([ago(1), ago(2), ago(3), ago(4), ago(5)], ago(9), now).locked).toBe(true);
  });
});

describe("authenticate (DB)", () => {
  const CEO_PW = "Ceo-password-2026";
  const SALES_PW = "Sales-password-2026";

  beforeAll(async () => {
    const db = await getDb();
    const at = new Date().toISOString();
    await db.insert(users).values([
      { id: "ceo-1", email: "ceo@test.example", name: "CEO", role: "ceo", ownerId: null, passwordHash: await hashPassword(CEO_PW), active: true, createdAt: at },
      { id: "sales-1", email: "am@test.example", name: "AM", role: "sales", ownerId: "OWN-101", passwordHash: await hashPassword(SALES_PW), active: true, createdAt: at },
      { id: "sales-2", email: "gone@test.example", name: "Gone", role: "sales", ownerId: null, passwordHash: await hashPassword(SALES_PW), active: false, createdAt: at },
      { id: "sales-3", email: "lock@test.example", name: "Lock", role: "sales", ownerId: null, passwordHash: await hashPassword(SALES_PW), active: true, createdAt: at },
    ]);
  }, 60_000);

  async function lastEvent() {
    const db = await getDb();
    const { desc } = await import("drizzle-orm");
    return (await db.select().from(auditEvents).orderBy(desc(auditEvents.id)).limit(1))[0];
  }

  it("signs each role in at its own door (email case-insensitive) and logs login", async () => {
    const r = await authenticate({ email: "CEO@test.example ", password: CEO_PW, portal: "ceo", ip: "1.1.1.1" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.user).toEqual({ id: "ceo-1", email: "ceo@test.example", name: "CEO", role: "ceo", ownerId: null });
    expect(await lastEvent()).toMatchObject({ type: "login", userId: "ceo-1", ip: "1.1.1.1" });

    const s = await authenticate({ email: "am@test.example", password: SALES_PW, portal: "sales" });
    expect(s.ok && s.user.ownerId).toBe("OWN-101");
  }, 30_000);

  it("refuses a sales account at the CEO door with the neutral error, and logs login_failed", async () => {
    const r = await authenticate({ email: "am@test.example", password: SALES_PW, portal: "ceo" });
    expect(r).toEqual({ ok: false, error: "invalid" });
    const e = await lastEvent();
    expect(e).toMatchObject({ type: "login_failed", userId: "sales-1" });
    expect(e.detail).toMatchObject({ email: "am@test.example", portal: "ceo", reason: "wrong_door" });
  }, 30_000);

  it("refuses the CEO at the sales door", async () => {
    const r = await authenticate({ email: "ceo@test.example", password: CEO_PW, portal: "sales" });
    expect(r).toEqual({ ok: false, error: "invalid" });
    expect((await lastEvent()).detail).toMatchObject({ reason: "wrong_door", portal: "sales" });
  }, 30_000);

  it("gives the same neutral error for unknown email, bad password and inactive account", async () => {
    expect(await authenticate({ email: "nobody@test.example", password: "x", portal: "sales" })).toEqual({ ok: false, error: "invalid" });
    expect(await authenticate({ email: "am@test.example", password: "wrong", portal: "sales" })).toEqual({ ok: false, error: "invalid" });
    expect(await authenticate({ email: "gone@test.example", password: SALES_PW, portal: "sales" })).toEqual({ ok: false, error: "invalid" });
    expect((await lastEvent()).detail).toMatchObject({ reason: "inactive" });
  }, 30_000);

  it("never stores the password in the audit log", async () => {
    const db = await getDb();
    const rows = await db.select().from(auditEvents);
    for (const r of rows) expect(JSON.stringify(r.detail)).not.toMatch(/password-2026/);
  });

  it("locks an email after 5 failures for 15 minutes, even with the right password, then unlocks", async () => {
    const t0 = new Date("2030-01-01T09:00:00.000Z");
    const at = (min: number) => new Date(t0.getTime() + min * 60_000);
    for (let i = 0; i < 5; i++) {
      const r = await authenticate({ email: "lock@test.example", password: "nope", portal: "sales", now: at(i) });
      expect(r).toEqual({ ok: false, error: "invalid" });
    }
    const locked = await authenticate({ email: "lock@test.example", password: SALES_PW, portal: "sales", now: at(5) });
    expect(locked.ok).toBe(false);
    if (!locked.ok) {
      expect(locked.error).toBe("locked");
      expect(locked.retryAfterSeconds).toBe(10 * 60); // first failure at t0, lock lifts at t0+15m
    }
    expect((await lastEvent()).detail).toMatchObject({ reason: "locked" });
    // Attempts while locked do not extend the lock.
    await authenticate({ email: "lock@test.example", password: "nope", portal: "sales", now: at(14) });
    const after = await authenticate({ email: "lock@test.example", password: SALES_PW, portal: "sales", now: at(15.1) });
    expect(after.ok).toBe(true);
  }, 60_000);

  it("locks unknown emails too (no account enumeration through the lockout)", async () => {
    const t0 = new Date("2030-02-01T09:00:00.000Z");
    for (let i = 0; i < 5; i++) await authenticate({ email: "ghost@test.example", password: "x", portal: "ceo", now: t0 });
    const r = await authenticate({ email: "ghost@test.example", password: "x", portal: "ceo", now: t0 });
    expect(r.ok === false && r.error).toBe("locked");
  }, 60_000);
});

describe("audit", () => {
  it("listEvents is CEO-only and logEvent redacts secret-looking keys", async () => {
    const { logEvent, listEvents, AuditAccessError } = await import("../../audit");
    await logEvent({ userId: "ceo-1", type: "export", detail: { dataset: "deals", password: "x", apiKey: "y" } });
    const ceo = { id: "ceo-1", email: "ceo@test.example", name: "CEO", role: "ceo" as const, ownerId: null };
    const ev = await listEvents(ceo, { limit: 1, type: "export" });
    expect(ev[0]).toMatchObject({ type: "export", userEmail: "ceo@test.example", detail: { dataset: "deals" } });
    expect(ev[0].detail).not.toHaveProperty("password");
    expect(ev[0].detail).not.toHaveProperty("apiKey");
    const sales = { ...ceo, id: "sales-1", role: "sales" as const };
    await expect(listEvents(sales)).rejects.toBeInstanceOf(AuditAccessError);
  });
});

describe("user management", () => {
  const ceo = { id: "ceo-1", email: "ceo@test.example", name: "CEO", role: "ceo" as const, ownerId: null };
  it("is CEO-only, creates users with a one-time password, and protects the last CEO", async () => {
    const { createUser, listUsers, setActive, updateUser, resetPassword, UserAdminError } = await import("../users");
    await expect(listUsers({ ...ceo, id: "sales-1", role: "sales" })).rejects.toBeInstanceOf(UserAdminError);
    const { user, temporaryPassword } = await createUser(ceo, { email: "New@Test.example", name: "New AM", role: "sales", ownerId: "OWN-102" });
    expect(user).toMatchObject({ email: "new@test.example", role: "sales", ownerId: "OWN-102", active: true });
    expect(passwordPolicyError(temporaryPassword!)).toBeNull();
    await expect(createUser(ceo, { email: "new@test.example", name: "Dup", role: "sales" })).rejects.toMatchObject({ code: "conflict" });
    await expect(setActive(ceo, "ceo-1", false)).rejects.toMatchObject({ code: "last_ceo" });
    await expect(updateUser(ceo, "ceo-1", { role: "sales" })).rejects.toMatchObject({ code: "last_ceo" });
    const r = await resetPassword(ceo, user.id);
    const ok = await authenticate({ email: "new@test.example", password: r.temporaryPassword!, portal: "sales" });
    expect(ok.ok).toBe(true);
  }, 60_000);
});
