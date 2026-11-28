// Executes the chat tools against a throwaway COPY of data/tamra.db (needs a synced DB; skips otherwise).
// Run: npx vitest run src/lib/chat   (needs the "@" alias in vitest config)
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/contracts";

vi.mock("server-only", () => ({}));

const SOURCE_DB = path.resolve(process.cwd(), "data/tamra.db");
const hasDb = existsSync(SOURCE_DB);
const dir = mkdtempSync(path.join(tmpdir(), "tamra-chat-test-"));
const dbFile = path.join(dir, "tamra.db");
if (hasDb) copyFileSync(SOURCE_DB, dbFile);
process.env.DATABASE_URL = `file:${dbFile}`;

const { executeTool, CHAT_TOOLS, TOOL_INPUTS } = await import("../tools");
const { runReadOnlySql, SqlToolError, __runLocalUnvalidatedForTests } = await import("../sql-exec");

afterAll(() => rmSync(dir, { recursive: true, force: true }));

const ceo: SessionUser = { id: "u-ceo", email: "ceo@example.test", name: "CEO", role: "ceo", ownerId: null };
const sales: SessionUser = { id: "u-sales", email: "s@example.test", name: "Sales", role: "sales", ownerId: "OWN-101" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- test assertions over loose JSON
const parse = (s: string) => JSON.parse(s) as Record<string, any>;

describe("tool definitions", () => {
  it("every declared tool has a zod validator and a strict object schema", () => {
    for (const t of CHAT_TOOLS) {
      expect(Object.keys(TOOL_INPUTS)).toContain(t.name);
      expect(t.input_schema.type).toBe("object");
      expect((t.input_schema as { additionalProperties?: boolean }).additionalProperties).toBe(false);
    }
    expect(CHAT_TOOLS.map((t) => t.name).sort()).toEqual(Object.keys(TOOL_INPUTS).sort());
  });
});

describe.skipIf(!hasDb)("run_sql against the snapshot", () => {
  it("returns exact aggregates", async () => {
    const r = await executeTool(ceo, "run_sql", {
      sql: "SELECT COUNT(*) AS deals, SUM(deal_stage='closedwon') AS won FROM deals",
      purpose: "Deal counts",
    });
    expect(r.ok).toBe(true);
    const body = parse(r.content);
    expect(body.columns).toEqual(["deals", "won"]);
    expect(body.rows).toEqual([[3307, 1045]]);
    expect(r.rowCount).toBe(1);
    expect(r.sql).toContain("FROM deals");
  });

  it("matches the verified AR outstanding figure", async () => {
    const r = await executeTool(ceo, "run_sql", {
      sql: "SELECT ROUND(SUM(amount_due), 2) AS ar, COUNT(*) AS n FROM invoices WHERE status = 'AUTHORISED'",
      purpose: "AR outstanding",
    });
    expect(parse(r.content).rows).toEqual([[5326438.16, 178]]);
  });

  it("caps rows and reports truncation", async () => {
    const r = await executeTool(ceo, "run_sql", { sql: "SELECT id FROM contacts ORDER BY id", purpose: "ids", max_rows: 25 });
    expect(r.ok).toBe(true);
    expect(r.rowCount).toBe(25);
    expect(r.truncated).toBe(true);
    expect(parse(r.content).truncated).toBe(true);

    const big = await runReadOnlySql(ceo, "SELECT id FROM contacts LIMIT 5000", { maxRows: 99999 });
    expect(big.rowCount).toBe(500);
    expect(big.truncated).toBe(true);
  });

  it("refuses internal tables and writes with an error result (never throws)", async () => {
    for (const sql of ["SELECT * FROM users", "SELECT * FROM audit_events", "DELETE FROM deals", "SELECT 1; SELECT 2"]) {
      const r = await executeTool(ceo, "run_sql", { sql, purpose: "x" });
      expect(r.ok, sql).toBe(false);
      expect(parse(r.content).error).toBeTruthy();
    }
  });

  it("reports SQLite errors back to the model", async () => {
    const r = await executeTool(ceo, "run_sql", { sql: "SELECT no_such_column FROM deals", purpose: "x" });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/no such column/i);
  });

  it("stops a runaway query at the time limit", async () => {
    const t0 = Date.now();
    await expect(
      runReadOnlySql(ceo, "WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c) SELECT COUNT(*) FROM c"),
    ).rejects.toMatchObject({ kind: "timeout" });
    expect(Date.now() - t0).toBeLessThan(9000);
  }, 15000);

  it("the read-only connection refuses writes even if the validator were bypassed", async () => {
    await expect(__runLocalUnvalidatedForTests(dbFile, "DELETE FROM deals")).rejects.toBeInstanceOf(SqlToolError);
    await expect(__runLocalUnvalidatedForTests(dbFile, "INSERT INTO owners (id) VALUES ('X')")).rejects.toBeInstanceOf(SqlToolError);
    await expect(__runLocalUnvalidatedForTests(dbFile, "ATTACH DATABASE ':memory:' AS x")).rejects.toBeInstanceOf(SqlToolError);
    // A write wrapped as a CTE-returning statement is still refused by query_only.
    await expect(
      __runLocalUnvalidatedForTests(dbFile, "WITH x AS (SELECT 1) UPDATE deals SET amount = 0 RETURNING id"),
    ).rejects.toBeInstanceOf(SqlToolError);
    const still = await runReadOnlySql(ceo, "SELECT COUNT(*) FROM deals");
    expect(still.rows).toEqual([[3307]]);
  });

  it("is CEO only", async () => {
    await expect(runReadOnlySql(sales, "SELECT 1")).rejects.toThrow(/may not read/);
    const r = await executeTool(sales, "run_sql", { sql: "SELECT 1", purpose: "x" });
    expect(r.ok).toBe(false);
  });
});

describe.skipIf(!hasDb)("high-level tools", () => {
  it("get_receivables matches the dashboard definitions", async () => {
    const r = await executeTool(ceo, "get_receivables", { top_customers: 5 });
    expect(r.ok).toBe(true);
    const { data_as_of, result } = parse(r.content);
    expect(data_as_of).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(result.summary.outstandingAmount).toBe(5326438.16);
    expect(result.summary.overdueCount).toBe(101);
    expect(result.overdue_by_customer).toHaveLength(5);
    // Aging buckets add up to the outstanding total.
    const agingTotal = result.summary.aging.reduce((s: number, b: { amount: number }) => s + b.amount, 0);
    expect(Math.round(agingTotal * 100) / 100).toBe(5326438.16);
  });

  it("get_pipeline returns all 7 stages", async () => {
    const r = await executeTool(ceo, "get_pipeline", {});
    const { result } = parse(r.content);
    expect(result.stages).toHaveLength(7);
    expect(result.stages.find((s: { stage: string }) => s.stage === "closedwon").count).toBe(1045);
    expect(result.summary.wonDeals).toBe(1045);
  });

  it("get_targets_vs_actual with a month returns one row per owner", async () => {
    const r = await executeTool(ceo, "get_targets_vs_actual", { month: "2026-01" });
    const { result } = parse(r.content);
    expect(result.month_rows).toHaveLength(6);
    expect(result.month_rows.find((x: { ownerId: string }) => x.ownerId === "OWN-101").targetAed).toBe(985000);
  });

  it("get_pnl, get_marketing_performance and get_business_overview run", async () => {
    const pnl = parse((await executeTool(ceo, "get_pnl", {})).content).result;
    expect(pnl.totals.revenue).toBe(55851149.06);
    const mkt = parse((await executeTool(ceo, "get_marketing_performance", {})).content).result;
    expect(mkt.by_campaign).toHaveLength(22);
    const overview = await executeTool(ceo, "get_business_overview", {});
    expect(overview.ok).toBe(true);
    expect(parse(overview.content).result.payroll.headcount).toBe(34);
  });

  it("validates tool input and refuses the sales role", async () => {
    expect((await executeTool(ceo, "get_pnl", { from_month: "2026-1" })).ok).toBe(false);
    expect((await executeTool(ceo, "get_pipeline", { owner_id: "OWN-101", extra: 1 })).ok).toBe(false);
    expect((await executeTool(ceo, "nope", {})).ok).toBe(false);
    const denied = await executeTool(sales, "get_receivables", {});
    expect(denied.ok).toBe(false);
    expect(denied.error).toMatch(/may not read/);
  });
});
