/**
 * Create / update dashboard users.
 *
 *   npm run seed:users              # CEO from SEED_CEO_EMAIL + SEED_CEO_PASSWORD (if set)
 *   npm run seed:users -- --dev     # also demo accounts with RANDOM passwords, written to .local/credentials.md
 *
 * package.json: "seed:users": "tsx --conditions=react-server scripts/seed-users.ts"
 * Env: reads .env.local / .env (DATABASE_URL, DATABASE_AUTH_TOKEN, SEED_CEO_EMAIL, SEED_CEO_PASSWORD, SEED_CEO_NAME,
 * TAMRA_API_BASE, TAMRA_API_KEY). Passwords are never printed; demo passwords go only to the gitignored .local/.
 * Re-running --dev gives the demo accounts NEW passwords and rewrites .local/credentials.md.
 */
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

function loadEnv() {
  for (const f of [".env.local", ".env"]) {
    if (existsSync(f)) {
      try {
        process.loadEnvFile(f);
      } catch {
        /* ignore malformed env file */
      }
    }
  }
}

type Role = "ceo" | "sales";
interface Seed {
  email: string;
  name: string;
  role: Role;
  ownerId: string | null;
  password: string;
  label: string;
}

async function crmOwners(): Promise<{ id: string; name: string; email: string; team: string | null }[]> {
  const { getDb } = await import("../src/lib/db/client");
  const { owners } = await import("../src/lib/db/schema");
  const db = await getDb();
  const rows = await db.select().from(owners);
  const fromDb = rows
    .filter((r) => !r.archived && r.email)
    .map((r) => ({ id: r.id, name: r.name || `${r.firstName} ${r.lastName}`, email: r.email!, team: r.team }));
  if (fromDb.length) return fromDb;

  console.log("owners table is empty (sync not run yet); fetching /crm/v3/owners from the Tamra API");
  const base = (process.env.TAMRA_API_BASE || "https://tamra-company-apis-saqr-academy.vercel.app").replace(/\/$/, "");
  const r = await fetch(`${base}/crm/v3/owners`, {
    headers: { Authorization: `Bearer ${process.env.TAMRA_API_KEY || process.env.TAMARA_API_KEY || "proxy-injected"}` },
  });
  if (!r.ok) throw new Error(`GET /crm/v3/owners failed: HTTP ${r.status}`);
  const body = (await r.json()) as {
    results: { id: string; firstName: string; lastName: string; email: string; team?: string; archived?: boolean }[];
  };
  return body.results
    .filter((o) => !o.archived && o.email)
    .map((o) => ({ id: o.id, name: `${o.firstName} ${o.lastName}`, email: o.email, team: o.team ?? null }));
}

async function run() {
  const dev = process.argv.includes("--dev");
  const { hashPassword, generatePassword, passwordPolicyError } = await import("../src/lib/auth/password");
  const { getDb } = await import("../src/lib/db/client");
  const { users } = await import("../src/lib/db/schema");
  const { eq } = await import("drizzle-orm");

  const seeds: Seed[] = [];
  const envEmail = process.env.SEED_CEO_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.SEED_CEO_PASSWORD;
  if (envEmail && envPassword) {
    const err = passwordPolicyError(envPassword);
    if (err) throw new Error(`SEED_CEO_PASSWORD rejected: ${err}`);
    seeds.push({
      email: envEmail,
      name: process.env.SEED_CEO_NAME?.trim() || "Chief Executive",
      role: "ceo",
      ownerId: null,
      password: envPassword,
      label: "CEO (from SEED_CEO_EMAIL)",
    });
  } else if (envEmail || envPassword) {
    console.warn("Set both SEED_CEO_EMAIL and SEED_CEO_PASSWORD to seed the CEO; skipping.");
  }

  const demo: Seed[] = [];
  if (dev) {
    demo.push(
      { email: "ceo@tamratrading.example", name: "Chief Executive", role: "ceo", ownerId: null, password: generatePassword(), label: "CEO" },
      { email: "head.sales@tamratrading.example", name: "Head of Sales", role: "sales", ownerId: null, password: generatePassword(), label: "Head of Sales (all owners)" },
    );
    for (const o of await crmOwners()) {
      demo.push({
        email: o.email.toLowerCase(),
        name: o.name,
        role: "sales",
        ownerId: o.id,
        password: generatePassword(),
        label: `Account manager ${o.id}${o.team ? ` · ${o.team}` : ""}`,
      });
    }
    seeds.push(...demo.filter((d) => !seeds.some((s) => s.email === d.email)));
  }

  if (!seeds.length) {
    console.log("Nothing to seed. Set SEED_CEO_EMAIL and SEED_CEO_PASSWORD, or pass --dev.");
    return;
  }

  const db = await getDb();
  for (const s of seeds) {
    const passwordHash = await hashPassword(s.password);
    const existing = (await db.select({ id: users.id }).from(users).where(eq(users.email, s.email)).limit(1))[0];
    if (existing) {
      await db
        .update(users)
        .set({ name: s.name, role: s.role, ownerId: s.ownerId, passwordHash, active: true })
        .where(eq(users.id, existing.id));
      console.log(`updated  ${s.role.padEnd(5)} ${s.email}`);
    } else {
      await db.insert(users).values({
        id: randomUUID(),
        email: s.email,
        name: s.name,
        role: s.role,
        ownerId: s.ownerId,
        passwordHash,
        active: true,
        createdAt: new Date().toISOString(),
      });
      console.log(`created  ${s.role.padEnd(5)} ${s.email}`);
    }
  }

  if (dev) {
    const file = path.join(process.cwd(), ".local", "credentials.md");
    mkdirSync(path.dirname(file), { recursive: true });
    const lines = [
      "# Tamra dashboard: local demo credentials",
      "",
      "Generated by `npm run seed:users -- --dev`. This file is gitignored (`/.local/`). Never commit or share it.",
      "Re-running the script issues new passwords.",
      "",
      "| Door | Account | Email | Password |",
      "|---|---|---|---|",
      ...demo.map(
        (d) => `| ${d.role === "ceo" ? "/ceo/login" : "/sales/login"} | ${d.label} | ${d.email} | \`${d.password}\` |`,
      ),
      "",
    ];
    writeFileSync(file, lines.join("\n"), { mode: 0o600 });
    try {
      chmodSync(file, 0o600);
    } catch {
      /* best effort */
    }
    console.log(`\n${demo.length} demo passwords written to .local/credentials.md (gitignored).`);
  }
}

function main() {
  loadEnv();
  // Node's fetch honours HTTPS_PROXY only with NODE_USE_ENV_PROXY=1 at process start (dev containers).
  if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
    const r = spawnSync(process.execPath, [...process.execArgv, ...process.argv.slice(1)], {
      stdio: "inherit",
      env: { ...process.env, NODE_USE_ENV_PROXY: "1", NODE_NO_WARNINGS: "1" },
    });
    process.exit(r.status ?? 1);
  }
  run().then(
    () => process.exit(0),
    (err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    },
  );
}

main();
