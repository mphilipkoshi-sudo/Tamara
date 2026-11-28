import "server-only";

import { spawn } from "node:child_process";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { assertAccess, type Domain, type SessionUser } from "@/lib/contracts";
import { validateSql } from "./sql-guard";
import { databaseAuthToken, databaseUrl } from "@/lib/db/client";

export const SQL_TIMEOUT_MS = 5000;
const MAX_CELL_CHARS = 400;

export interface SqlResult {
  columns: string[];
  rows: unknown[][];
  rowCount: number;
  /** More rows existed than the limit allowed. */
  truncated: boolean;
  limit: number;
  ms: number;
  sql: string;
}

export class SqlToolError extends Error {
  constructor(message: string, public kind: "rejected" | "timeout" | "sqlite" | "internal") {
    super(message);
    this.name = "SqlToolError";
  }
}

/** The SQL tool spans every business domain, so the caller must be allowed all of them (today: the CEO). */
const ALL_DOMAINS: Domain[] = ["crm", "targets", "erp", "finance", "payroll", "marketing", "teams"];

/**
 * Run one model-written, read-only query against the business snapshot tables.
 * Layers: validateSql (single SELECT/WITH, no internal tables, no comments) -> row cap by wrapping ->
 * separate read-only connection -> reader check -> hard time limit.
 */
export async function runReadOnlySql(user: SessionUser, sql: string, opts: { maxRows?: number } = {}): Promise<SqlResult> {
  for (const d of ALL_DOMAINS) assertAccess(user, d);
  const v = validateSql(sql, opts);
  if (!v.ok) throw new SqlToolError(v.reason, "rejected");

  const url = databaseUrl();
  const t0 = Date.now();
  const raw = url.startsWith("file:") ? await runLocal(fileUrlToPath(url), v.wrapped) : await runRemote(url, v.wrapped);
  const truncated = raw.rows.length > v.limit;
  const rows = (truncated ? raw.rows.slice(0, v.limit) : raw.rows).map((r) => r.map(cleanCell));
  return { columns: raw.columns, rows, rowCount: rows.length, truncated, limit: v.limit, ms: Date.now() - t0, sql: v.sql };
}

function fileUrlToPath(url: string): string {
  const p = url.slice("file:".length).split("?")[0]!;
  if (!p || p === ":memory:") throw new SqlToolError("The SQL tool needs a file or remote database.", "internal");
  return path.resolve(process.cwd(), p);
}

function cleanCell(v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (typeof v === "bigint") return Number.isSafeInteger(Number(v)) ? Number(v) : v.toString();
  if (typeof v === "string") return v.length > MAX_CELL_CHARS ? `${v.slice(0, MAX_CELL_CHARS)}… [${v.length} chars]` : v;
  if (typeof v === "number" || typeof v === "boolean") return v;
  if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return `<blob ${(v as ArrayBuffer).byteLength} bytes>`;
  if (typeof v === "object" && v && "type" in v && (v as { type: unknown }).type === "Buffer") return "<blob>";
  return String(v);
}

// ---------------------------------------------------------------------------------------------------------------
// Local file DB: run in a short-lived child process. libsql's local driver executes synchronously on the calling
// thread, so an in-process timer cannot stop a runaway query (e.g. a cross join or an unbounded recursive CTE).
// A child process can be killed, which gives a real time limit and keeps the server's event loop free.

const CHILD_SCRIPT = String.raw`
const Database = require("libsql");
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  const out = (o) => process.stdout.write(JSON.stringify(o, (k, v) => (typeof v === "bigint" ? Number(v) : v)));
  try {
    const { file, sql } = JSON.parse(input);
    const db = new Database(file);
    db.exec("PRAGMA query_only = ON");
    const stmt = db.prepare(sql);
    if (!stmt.reader) { out({ error: "Only queries that return rows are allowed." }); return; }
    const columns = stmt.columns().map((c) => c.name);
    const rows = stmt.raw(true).all().map((r) => r.map((v) => {
      if (v && typeof v === "object" && (v instanceof Uint8Array || ArrayBuffer.isView(v) || v instanceof ArrayBuffer)) return "<blob " + v.byteLength + " bytes>";
      if (typeof v === "string" && v.length > 400) return v.slice(0, 400) + "… [" + v.length + " chars]";
      return v;
    }));
    db.close();
    out({ columns, rows });
  } catch (e) {
    out({ error: String((e && e.message) || e) });
  }
});
`;

interface RawResult {
  columns: string[];
  rows: unknown[][];
}

/** @internal Exported for tests only: runs SQL on the local read-only runner WITHOUT the validator. */
export function __runLocalUnvalidatedForTests(file: string, sql: string): Promise<RawResult> {
  return runLocal(file, sql);
}

function runLocal(file: string, sql: string): Promise<RawResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["-e", CHILD_SCRIPT], {
      cwd: process.cwd(), // resolves require("libsql") from the app's node_modules
      env: { PATH: process.env.PATH ?? "", NODE_ENV: process.env.NODE_ENV ?? "production" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(() => reject(new SqlToolError(`Query took longer than ${SQL_TIMEOUT_MS / 1000}s and was stopped. Simplify it (filter earlier, avoid cross joins).`, "timeout")));
    }, SQL_TIMEOUT_MS);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (c: string) => {
      stdout += c;
      if (stdout.length > 8_000_000) {
        child.kill("SIGKILL");
        finish(() => reject(new SqlToolError("Result too large; select fewer columns or rows.", "rejected")));
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (c: string) => (stderr += c.slice(0, 2000)));
    child.on("error", (err) => finish(() => reject(new SqlToolError(`Could not start the query runner: ${err.message}`, "internal"))));
    child.on("close", () =>
      finish(() => {
        try {
          const parsed = JSON.parse(stdout) as { columns?: string[]; rows?: unknown[][]; error?: string };
          if (parsed.error) reject(new SqlToolError(parsed.error, "sqlite"));
          else resolve({ columns: parsed.columns ?? [], rows: parsed.rows ?? [] });
        } catch {
          reject(new SqlToolError(`Query runner failed${stderr ? `: ${stderr.trim().split("\n")[0]}` : ""}.`, "internal"));
        }
      }),
    );
    child.stdin.end(JSON.stringify({ file, sql }));
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Remote libSQL (Turso in production): a dedicated client, the query runs inside a READ transaction (writes are
// refused by the server), and the call is abandoned after the time limit.

const g = globalThis as unknown as { __tamraChatSqlClient?: Client };

function remoteClient(url: string): Client {
  if (!g.__tamraChatSqlClient) {
    g.__tamraChatSqlClient = createClient({ url, authToken: databaseAuthToken() });
  }
  return g.__tamraChatSqlClient;
}

async function runRemote(url: string, sql: string): Promise<RawResult> {
  const client = remoteClient(url);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new SqlToolError(`Query took longer than ${SQL_TIMEOUT_MS / 1000}s and was stopped.`, "timeout")),
      SQL_TIMEOUT_MS,
    );
  });
  try {
    const [rs] = await Promise.race([client.batch([sql], "read"), timeout]);
    if (!rs) return { columns: [], rows: [] };
    return { columns: rs.columns, rows: rs.rows.map((row) => rs.columns.map((_, i) => row[i])) };
  } catch (e) {
    if (e instanceof SqlToolError) throw e;
    throw new SqlToolError(e instanceof Error ? e.message : String(e), "sqlite");
  } finally {
    clearTimeout(timer);
  }
}
