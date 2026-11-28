// Cross-checks DB aggregates (through src/lib/data) against live Tamra API totals.
// Needs a synced DB (npm run sync) and network access to the Tamra API. ~20 API calls.
// Skipped unless TAMRA_VERIFY=1 so the normal unit-test run stays offline.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const enabled = process.env.TAMRA_VERIFY === "1";

describe.skipIf(!enabled)("DB vs Tamra API cross-checks", () => {
  it(
    "every aggregate matches the API",
    async () => {
      const { runChecks } = await import("./verify");
      const results = await runChecks();
      const failed = results.filter((r) => !r.ok);
      for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name}: db=${r.db} api=${r.api}`);
      expect(results.length).toBeGreaterThanOrEqual(5);
      expect(failed).toEqual([]);
    },
    120_000,
  );
});
