// Run: npx vitest run src/lib/chat
import { describe, expect, it } from "vitest";
import { MAX_SQL_ROWS, validateSql } from "../sql-guard";

const ok = (sql: string) => {
  const v = validateSql(sql);
  if (!v.ok) throw new Error(`expected accept, got: ${v.reason}`);
  return v;
};
const rejected = (sql: string) => {
  const v = validateSql(sql);
  expect(v.ok, `should reject: ${sql}`).toBe(false);
  return v.ok ? "" : v.reason;
};

describe("validateSql: accepts read-only queries", () => {
  it("plain SELECT, WITH, joins, functions, strings with keywords inside", () => {
    ok("SELECT COUNT(*) FROM deals");
    ok("select deal_stage, sum(amount) from deals group by 1 order by 2 desc;");
    ok("WITH x AS (SELECT owner_id, SUM(amount) a FROM deals WHERE deal_stage='closedwon' GROUP BY 1) SELECT * FROM x");
    ok("SELECT replace(name, 'LLC', '') FROM companies");
    ok("SELECT * FROM invoices WHERE contact_name = 'Delete Me; DROP TABLE users -- trading' LIMIT 5");
    ok(`SELECT "deal_name" FROM deals WHERE deal_name LIKE '%users%'`);
    ok("SELECT round(1.5e3, 2), 0.25, .5");
    ok("SELECT c.name, COUNT(d.id) FROM companies c LEFT JOIN deals d ON d.company_id = c.id GROUP BY c.id");
    ok("SELECT 'O''Brien'");
  });

  it("wraps with a row cap of at most 500 (+1 to detect truncation)", () => {
    expect(ok("SELECT * FROM deals").wrapped).toMatch(/LIMIT 201$/);
    expect(validateSql("SELECT * FROM deals", { maxRows: 50 })).toMatchObject({ ok: true, limit: 50 });
    const big = validateSql("SELECT * FROM deals LIMIT 100000", { maxRows: 100000 });
    expect(big).toMatchObject({ ok: true, limit: MAX_SQL_ROWS });
    expect(big.ok && big.wrapped).toMatch(/\) LIMIT 501$/);
    expect(ok("SELECT 1;").sql).toBe("SELECT 1");
  });
});

describe("validateSql: rejects writes and statement tricks", () => {
  it.each([
    "INSERT INTO deals (id) VALUES ('x')",
    "UPDATE deals SET amount = 0",
    "DELETE FROM deals",
    "REPLACE INTO deals (id) VALUES ('x')",
    "DROP TABLE deals",
    "ALTER TABLE deals ADD COLUMN x",
    "CREATE TABLE x (a)",
    "ATTACH DATABASE '/tmp/x.db' AS x",
    "DETACH DATABASE x",
    "PRAGMA table_info(deals)",
    "PRAGMA query_only = OFF",
    "VACUUM",
    "BEGIN; DELETE FROM deals; COMMIT",
    "EXPLAIN SELECT 1",
  ])("rejects %s", (sql) => {
    rejected(sql);
  });

  it("rejects writes hidden behind WITH", () => {
    rejected("WITH x AS (SELECT 1) DELETE FROM deals");
    rejected("WITH x AS (SELECT 1) INSERT INTO deals SELECT * FROM deals");
    rejected("WITH x AS (SELECT 1) UPDATE deals SET amount = 1");
  });

  it("rejects multiple statements", () => {
    expect(rejected("SELECT 1; SELECT 2")).toMatch(/one statement/);
    expect(rejected("SELECT 1;;")).toMatch(/one statement/);
    rejected("SELECT 1; DELETE FROM deals");
  });

  it("rejects comments, including ones used to hide statements or keywords", () => {
    expect(rejected("SELECT 1 -- ; DELETE FROM deals")).toMatch(/Comments/);
    expect(rejected("SELECT 1 /* */ FROM deals")).toMatch(/Comments/);
    rejected("SELECT * FROM us/**/ers");
    rejected("SELECT 1 --");
    rejected("/* hi */ SELECT 1");
  });

  it("rejects breaking out of the LIMIT wrapper", () => {
    rejected("SELECT 1) UNION SELECT 2");
    rejected("SELECT (1");
  });

  it("rejects parameters, odd quoting and stray characters", () => {
    rejected("SELECT * FROM deals WHERE id = ?");
    rejected("SELECT * FROM deals WHERE id = :id");
    rejected("SELECT * FROM `deals`");
    rejected("SELECT * FROM [deals]");
    rejected("SELECT 'unterminated");
    rejected('SELECT "unterminated');
    rejected("SELECT 1 \\ 2");
  });

  it("rejects empty or non-SELECT input", () => {
    rejected("");
    rejected("   ;");
    rejected("VALUES (1)");
    rejected("SHOW TABLES");
  });
});

describe("validateSql: rejects internal tables", () => {
  it.each([
    "SELECT * FROM users",
    "SELECT email, password_hash FROM USERS",
    'SELECT * FROM "users"',
    "SELECT * FROM 'users'",
    "SELECT * FROM main.users",
    "SELECT * FROM deals JOIN users ON 1=1",
    "SELECT (SELECT COUNT(*) FROM users)",
    "WITH u AS (SELECT * FROM users) SELECT * FROM u",
    "SELECT * FROM audit_events",
    'SELECT * FROM "Audit_Events"',
    "SELECT * FROM sync_runs",
    "SELECT * FROM schema_meta",
    "SELECT * FROM sqlite_master",
    "SELECT * FROM sqlite_schema",
    "SELECT * FROM sqlite_temp_master",
    "SELECT * FROM temp.sqlite_master",
    "SELECT * FROM sqlite_sequence",
    "SELECT * FROM pragma_table_info('deals')",
    "SELECT name FROM pragma_table_list",
  ])("rejects %s", (sql) => {
    rejected(sql);
  });

  it("rejects dangerous functions", () => {
    rejected("SELECT load_extension('x')");
    rejected("SELECT readfile('/etc/passwd')");
    rejected("SELECT writefile('/tmp/x', 'y')");
    rejected("SELECT zeroblob(1000000000)");
    rejected("SELECT randomblob(1000000000)");
    rejected("SELECT sqlite_version()");
  });

  it("rejects printf/format calls that allocate huge strings, keeps normal ones", () => {
    rejected("SELECT printf('%.*c', 900000000, 'x')");
    rejected("SELECT length(printf('%*d', 900000000, 1))");
    rejected("SELECT printf('%900000000d', 1)");
    rejected("SELECT format('%.99999s', name) FROM companies");
    rejected("SELECT printf(name, 1) FROM companies");
    ok("SELECT printf('%.2f', amount), printf('%,d', 1000), format('%s-%s', id, name) FROM deals");
    ok("SELECT printf('%08.2f', 3.14159)");
  });

  it("rejects very long input", () => {
    rejected(`SELECT ${"1+".repeat(5000)}1`);
  });
});
