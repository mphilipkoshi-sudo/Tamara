import "server-only";

import { getClient } from "@/lib/db/client";
import { passwordPolicyError } from "@/lib/auth/password";
import { getRecoveryStatus } from "@/lib/auth/recovery";

// Public deployment check. Says only whether each setting is present and the DB answers; never any value.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const set = (...names: string[]) => names.some((n) => !!process.env[n]);
  const configured = {
    database: set("DATABASE_URL", "TURSO_DATABASE_URL", "LIBSQL_URL"),
    databaseToken: set("DATABASE_AUTH_TOKEN", "TURSO_AUTH_TOKEN", "LIBSQL_AUTH_TOKEN"),
    sessionSecret: (process.env.SESSION_SECRET ?? "").length >= 32,
    cronSecret: set("CRON_SECRET"),
    tamraApiKey: set("TAMRA_API_KEY", "TAMARA_API_KEY"),
    anthropicApiKey: set("ANTHROPIC_API_KEY"),
    seedCeo: set("SEED_CEO_EMAIL") && set("SEED_CEO_PASSWORD"),
  };
  // Why the first-run CEO could not be created, without revealing either value.
  let seedCeoProblem: string | null = null;
  const seedEmail = process.env.SEED_CEO_EMAIL ?? "";
  const seedPassword = process.env.SEED_CEO_PASSWORD ?? "";
  if (configured.seedCeo) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(seedEmail.trim())) seedCeoProblem = "SEED_CEO_EMAIL does not look like an email address.";
    else if (seedPassword !== seedPassword.trim()) seedCeoProblem = "SEED_CEO_PASSWORD starts or ends with a space or line break.";
    else seedCeoProblem = passwordPolicyError(seedPassword);
  }
  let database = "ok";
  let dataSynced = false;
  let users = 0;
  try {
    const c = await getClient();
    const s = await c.execute("SELECT COUNT(*) AS n FROM sync_runs WHERE status = 'success'");
    dataSynced = Number(s.rows[0]?.n ?? 0) > 0;
    const u = await c.execute("SELECT COUNT(*) AS n FROM users");
    users = Number(u.rows[0]?.n ?? 0);
  } catch (err) {
    database = `error: ${err instanceof Error ? err.message.split("\n")[0].slice(0, 160) : "unknown"}`;
  }
  let recovery: Record<string, unknown> = { active: false };
  try {
    const r = await getRecoveryStatus();
    recovery = r.active
      ? { active: true, problem: r.problem, used: r.used, warning: "Delete RECOVER_CEO_EMAIL and RECOVER_CEO_PASSWORD once you can sign in." }
      : r;
  } catch {
    /* database error already reported */
  }
  const ok = database === "ok" && configured.sessionSecret;
  return Response.json({ ok, database, dataSynced, hasUsers: users > 0, configured, seedCeoProblem: users > 0 ? null : seedCeoProblem, recovery }, { status: ok ? 200 : 503 });
}
