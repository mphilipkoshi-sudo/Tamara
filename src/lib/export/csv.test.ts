import { describe, expect, it } from "vitest";
import { csvCell, csvFileName, guardFormula, toCsv } from "./csv";
import { canExport, exportableDatasets, isExportDataset } from "./catalog";

describe("csvCell escaping", () => {
  it("leaves plain values alone", () => {
    expect(csvCell("Al Wasl")).toBe("Al Wasl");
    expect(csvCell(1234.5)).toBe("1234.5");
    expect(csvCell(-1250.75)).toBe("-1250.75"); // numbers are never formula-guarded
    expect(csvCell(true)).toBe("true");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(Number.NaN)).toBe("");
  });
  it("quotes commas, quotes, newlines and edge whitespace", () => {
    expect(csvCell("Smith, John")).toBe('"Smith, John"');
    expect(csvCell('He said "hi"')).toBe('"He said ""hi"""');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(csvCell("a\r\nb")).toBe('"a\r\nb"');
    expect(csvCell(" padded ")).toBe('" padded "');
  });
});

describe("formula injection guard", () => {
  it.each(["=1+1", "+SUM(A1)", "-2+3", "@cmd", "\tx", "\rx", '=HYPERLINK("http://evil","x")'])("neutralises %j", (v) => {
    expect(guardFormula(v).startsWith("'")).toBe(true);
    expect(csvCell(v).replace(/^"/, "").startsWith("'")).toBe(true);
  });
  it("combines guard and quoting", () => {
    expect(csvCell('=HYPERLINK("http://evil","x")')).toBe(`"'=HYPERLINK(""http://evil"",""x"")"`);
    expect(csvCell("=1,2")).toBe(`"'=1,2"`);
  });
  it("does not touch safe strings", () => {
    expect(guardFormula("OWN-101")).toBe("OWN-101");
    expect(guardFormula("a=b")).toBe("a=b");
    expect(guardFormula("")).toBe("");
  });
});

describe("toCsv", () => {
  it("writes BOM, header and CRLF rows", () => {
    const out = toCsv(
      [
        { key: "a", header: "Name", value: (r: { a: string; b: number }) => r.a },
        { key: "b", header: "Amount (AED)", value: (r) => r.b },
      ],
      [
        { a: "x", b: 1 },
        { a: "=evil", b: -2 },
      ],
    );
    expect(out).toBe("﻿Name,Amount (AED)\r\nx,1\r\n'=evil,-2\r\n");
    expect(toCsv([{ key: "a", header: "A", value: () => 1 }], [], { bom: false })).toBe("A\r\n");
  });
  it("makes safe file names", () => {
    expect(csvFileName("deals", "2026-11-26")).toBe("tamra-deals-2026-11-26.csv");
    expect(csvFileName('../x"; y', "2026")).toBe("tamra-x-y-2026.csv");
  });
});

describe("export catalog", () => {
  it("sales may export only CRM, targets and their own alerts", () => {
    expect(exportableDatasets("sales")).toEqual(["deals", "companies", "contacts", "targets", "alerts"]);
    expect(canExport("sales", "invoices")).toBe(false);
    expect(canExport("sales", "campaigns")).toBe(false);
    expect(exportableDatasets("ceo")).toHaveLength(10);
    expect(isExportDataset("payroll")).toBe(false);
    expect(isExportDataset("summary")).toBe(false);
  });
});
