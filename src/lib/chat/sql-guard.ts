// Read-only SQL validator for the chat's run_sql tool. Pure (no DB, no server imports) so it is unit-testable.
//
// Defence in depth: this validator is the first layer. The executor also runs on a separate connection with
// PRAGMA query_only=ON (local file) or a READ transaction (remote libSQL), checks the prepared statement is a
// reader, caps rows by wrapping the query, and enforces a hard time limit.

export const MAX_SQL_ROWS = 500;
export const DEFAULT_SQL_ROWS = 200;
export const MAX_SQL_CHARS = 8000;

/** Tables the model may never read, even indirectly. Lower-case. */
export const FORBIDDEN_TABLES = ["users", "audit_events", "sync_runs", "schema_meta"] as const;
/** Any identifier with these prefixes is refused (SQLite internals, pragma table-valued functions). */
const FORBIDDEN_PREFIXES = ["sqlite_", "pragma_", "libsql_"];

/** Statement keywords that never belong in a read-only query. */
const FORBIDDEN_KEYWORDS = new Set([
  "insert",
  "update",
  "delete",
  "drop",
  "alter",
  "create",
  "attach",
  "detach",
  "pragma",
  "vacuum",
  "reindex",
  "analyze",
  "begin",
  "commit",
  "rollback",
  "savepoint",
  "release",
  "transaction",
  "returning",
  "upsert",
  "conflict",
]);

/** Functions that touch the filesystem, load code, or can exhaust memory. */
const FORBIDDEN_FUNCTIONS = new Set([
  "load_extension",
  "readfile",
  "writefile",
  "edit",
  "fts3_tokenizer",
  "zeroblob",
  "randomblob",
  "sqlite_compileoption_get",
  "sqlite_compileoption_used",
  "sqlite_offset",
  "sqlite_source_id",
  "sqlite_version",
]);

type TokKind = "word" | "string" | "qident" | "number" | "punct";
interface Tok {
  kind: TokKind;
  /** Lower-cased for words; the literal/identifier content for strings and quoted identifiers. */
  value: string;
}

export type SqlValidation =
  | { ok: true; sql: string; wrapped: string; limit: number }
  | { ok: false; reason: string };

class SqlRejected extends Error {}

function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i]!;
    // whitespace
    if (c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f" || c === "\v") {
      i++;
      continue;
    }
    // comments are refused outright: they are the classic way to hide a second statement or a keyword
    if ((c === "-" && src[i + 1] === "-") || (c === "/" && src[i + 1] === "*")) {
      throw new SqlRejected("Comments are not allowed in queries.");
    }
    if (c === "'") {
      let j = i + 1;
      let val = "";
      for (;;) {
        if (j >= n) throw new SqlRejected("Unterminated string literal.");
        if (src[j] === "'") {
          if (src[j + 1] === "'") {
            val += "'";
            j += 2;
            continue;
          }
          break;
        }
        val += src[j];
        j++;
      }
      toks.push({ kind: "string", value: val });
      i = j + 1;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      let val = "";
      for (;;) {
        if (j >= n) throw new SqlRejected("Unterminated quoted identifier.");
        if (src[j] === '"') {
          if (src[j + 1] === '"') {
            val += '"';
            j += 2;
            continue;
          }
          break;
        }
        val += src[j];
        j++;
      }
      toks.push({ kind: "qident", value: val });
      i = j + 1;
      continue;
    }
    if (c === "`" || c === "[") {
      throw new SqlRejected('Use double quotes ("name") for quoted identifiers.');
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(src[j]!)) j++;
      toks.push({ kind: "word", value: src.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      let j = i + 1;
      while (j < n && /[0-9A-Za-z_.]/.test(src[j]!)) {
        // exponent sign: 1e-5
        if ((src[j] === "e" || src[j] === "E") && (src[j + 1] === "+" || src[j + 1] === "-")) j++;
        j++;
      }
      toks.push({ kind: "number", value: src.slice(i, j) });
      i = j;
      continue;
    }
    if (c === "?" || c === ":" || c === "@" || c === "$" || c === "#") {
      throw new SqlRejected("Bound parameters are not supported; write literal values.");
    }
    if ("(),.;=<>!|+-*/%&~".includes(c)) {
      toks.push({ kind: "punct", value: c });
      i++;
      continue;
    }
    throw new SqlRejected(`Unsupported character ${JSON.stringify(c)} outside a string.`);
  }
  return toks;
}

function isForbiddenName(name: string): string | null {
  const v = name.trim().toLowerCase();
  if ((FORBIDDEN_TABLES as readonly string[]).includes(v)) return `Table "${v}" is not available to the assistant.`;
  for (const p of FORBIDDEN_PREFIXES) if (v.startsWith(p)) return `"${v}" is an internal object and is not available.`;
  return null;
}

/**
 * Validate a model-written query and build the row-capped version to execute.
 * Accepts exactly one SELECT or WITH ... SELECT statement (an optional trailing semicolon is dropped).
 */
export function validateSql(input: string, opts: { maxRows?: number } = {}): SqlValidation {
  try {
    if (typeof input !== "string") throw new SqlRejected("Query must be a string.");
    if (input.length > MAX_SQL_CHARS) throw new SqlRejected(`Query is longer than ${MAX_SQL_CHARS} characters.`);
    const toks = tokenize(input);

    // Single statement: at most one semicolon, and only as the very last token.
    const semis = toks.reduce((k, t, idx) => (t.kind === "punct" && t.value === ";" ? [...k, idx] : k), [] as number[]);
    if (semis.length > 1 || (semis.length === 1 && semis[0] !== toks.length - 1)) {
      throw new SqlRejected("Only one statement is allowed.");
    }
    if (semis.length === 1) toks.pop();
    if (toks.length === 0) throw new SqlRejected("Query is empty.");

    const first = toks[0]!;
    if (first.kind !== "word" || (first.value !== "select" && first.value !== "with")) {
      throw new SqlRejected("Only SELECT (or WITH ... SELECT) queries are allowed.");
    }

    let depth = 0;
    for (let k = 0; k < toks.length; k++) {
      const t = toks[k]!;
      const next = toks[k + 1];
      if (t.kind === "punct") {
        if (t.value === "(") depth++;
        if (t.value === ")") {
          depth--;
          if (depth < 0) throw new SqlRejected("Unbalanced parentheses.");
        }
        continue;
      }
      if (t.kind === "word") {
        if (FORBIDDEN_KEYWORDS.has(t.value)) {
          throw new SqlRejected(`"${t.value.toUpperCase()}" is not allowed: queries are read-only.`);
        }
        // REPLACE is a statement keyword and also a string function; only the function form is allowed.
        if (t.value === "replace" && !(next?.kind === "punct" && next.value === "(")) {
          throw new SqlRejected('"REPLACE" is only allowed as the replace() string function.');
        }
        if (FORBIDDEN_FUNCTIONS.has(t.value)) throw new SqlRejected(`Function ${t.value}() is not allowed.`);
        // printf('%.*c', 900000000, 'x') makes SQLite allocate ~1 GB: refuse '*' widths and widths/precisions
        // of 4+ digits. A format that is not a literal is refused too, since it could carry the same thing.
        if ((t.value === "printf" || t.value === "format") && next?.kind === "punct" && next.value === "(") {
          const fmt = toks[k + 2];
          if (!fmt || fmt.kind !== "string") throw new SqlRejected(`${t.value}() needs a literal format string.`);
          if (/%[-+ 0#,!]*(\*|\d{4,})|%[-+ 0#,!]*\d*\.(\*|\d{4,})/.test(fmt.value)) {
            throw new SqlRejected(`${t.value}() widths and precisions must be literal and under 1000.`);
          }
        }
      }
      if (t.kind === "word" || t.kind === "qident" || t.kind === "string") {
        // Strings count too: SQLite accepts FROM 'users' as a table name.
        const bad = isForbiddenName(t.value);
        if (bad) throw new SqlRejected(bad);
      }
      if (t.kind === "qident" && FORBIDDEN_FUNCTIONS.has(t.value.toLowerCase())) {
        throw new SqlRejected(`Function ${t.value}() is not allowed.`);
      }
    }
    if (depth !== 0) throw new SqlRejected("Unbalanced parentheses.");

    const sql = input.trim().replace(/;\s*$/, "");
    const limit = Math.max(1, Math.min(MAX_SQL_ROWS, Math.floor(opts.maxRows ?? DEFAULT_SQL_ROWS)));
    // Fetch one extra row so the caller can tell the result was cut off.
    const wrapped = `SELECT * FROM (\n${sql}\n) LIMIT ${limit + 1}`;
    return { ok: true, sql, wrapped, limit };
  } catch (e) {
    if (e instanceof SqlRejected) return { ok: false, reason: e.message };
    throw e;
  }
}
