// Pure CSV writer (RFC 4180) with a guard against CSV/formula injection. No server-only: unit-tested directly.

export type CsvValue = string | number | boolean | null | undefined | Date;

export interface CsvColumn<T> {
  key: string;
  header: string;
  value: (row: T) => CsvValue;
}

/** Characters that make spreadsheet apps treat a cell as a formula (OWASP list, incl. tab and CR). */
const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * Neutralise formula injection: a *string* starting with = + - @ (or tab / CR) gets a leading apostrophe,
 * so Excel / Sheets / LibreOffice show it as text. Real numbers (e.g. -1250.5) are typed numbers and are
 * never prefixed.
 */
export function guardFormula(s: string): string {
  return FORMULA_START.test(s) ? `'${s}` : s;
}

/** One cell: format, guard, then quote when needed. */
export function csvCell(v: CsvValue): string {
  if (v === null || v === undefined) return "";
  let s: string;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "";
    s = String(v); // full precision, no thousands separators; never formula-guarded
  } else if (typeof v === "boolean") {
    s = v ? "true" : "false";
  } else if (v instanceof Date) {
    s = Number.isNaN(v.getTime()) ? "" : v.toISOString();
  } else {
    s = guardFormula(String(v));
  }
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function csvRow(values: CsvValue[]): string {
  return values.map(csvCell).join(",");
}

/** Full document: UTF-8 BOM (so Excel reads Arabic names correctly), header row, CRLF line endings. */
export function toCsv<T>(columns: CsvColumn<T>[], rows: T[], opts: { bom?: boolean } = {}): string {
  const lines = [csvRow(columns.map((c) => c.header)), ...rows.map((r) => csvRow(columns.map((c) => c.value(r))))];
  return (opts.bom === false ? "" : "﻿") + lines.join("\r\n") + "\r\n";
}

/** Safe file name: dataset + as-of date, ASCII only. */
export function csvFileName(dataset: string, asOf: string): string {
  const clean = (s: string) => s.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  return `tamra-${clean(dataset)}-${clean(asOf)}.csv`;
}
