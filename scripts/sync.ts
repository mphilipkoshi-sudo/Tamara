/**
 * Full sync of the six Tamra systems into the database.
 *
 *   npm run sync              # full sync, then print counts
 *   npm run sync -- --verify  # full sync, then cross-check DB aggregates against live API totals
 *   npm run sync -- --verify-only
 *
 * package.json: "sync": "tsx --conditions=react-server scripts/sync.ts"
 * (`--conditions=react-server` makes `import "server-only"` a no-op outside Next.js.)
 * Env: reads .env.local / .env if present (DATABASE_URL, DATABASE_AUTH_TOKEN, TAMRA_API_KEY, TAMRA_API_BASE).
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

function main() {
  for (const f of [".env.local", ".env"]) {
    if (existsSync(f)) {
      try {
        process.loadEnvFile(f);
      } catch {
        /* ignore malformed env file */
      }
    }
  }

  // Behind an HTTPS proxy (dev containers), Node's fetch only honours HTTPS_PROXY with NODE_USE_ENV_PROXY=1,
  // which must be set at process start. Re-exec ourselves once with it.
  if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
    const r = spawnSync(process.execPath, [...process.execArgv, ...process.argv.slice(1)], {
      stdio: "inherit",
      env: { ...process.env, NODE_USE_ENV_PROXY: "1", NODE_NO_WARNINGS: "1" },
    });
    process.exit(r.status ?? 1);
  }

  return run();
}

async function run() {
  const args = new Set(process.argv.slice(2));
  const { runFullSync } = await import("../src/lib/sync/run");
  const { runChecks } = await import("../src/lib/sync/verify");

  if (!args.has("--verify-only")) {
    const res = await runFullSync({ trigger: "cli", log: (m) => console.log(`[sync] ${m}`) });
    if (res.status !== "success") {
      console.error(`[sync] ${res.status}: ${res.error}`);
      process.exit(1);
    }
    console.table(res.counts);
    console.log(`[sync] data_as_of=${res.dataAsOf} requests=${res.apiRequests} in ${(res.durationMs / 1000).toFixed(1)}s`);
  }

  if (args.has("--verify") || args.has("--verify-only")) {
    const results = await runChecks();
    for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}: db=${r.db} api=${r.api}`);
    const failed = results.filter((r) => !r.ok).length;
    console.log(`[verify] ${results.length - failed}/${results.length} checks passed`);
    if (failed) process.exit(1);
  }
}

Promise.resolve(main()).catch((err) => {
  console.error(err);
  process.exit(1);
});
