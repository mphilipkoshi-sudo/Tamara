"use client";

import { Fragment, useMemo, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

// A small, safe markdown renderer for the assistant's answers: headings, paragraphs, lists, GFM tables,
// fenced code, bold / italic / inline code. It builds React elements only (no HTML injection), and is
// tolerant of half-finished input while the answer streams in.

type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "para"; text: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "table"; header: string[]; align: ("left" | "right" | "center" | null)[]; rows: string[][] }
  | { kind: "code"; text: string }
  | { kind: "rule" };

const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map((c) => c.trim());
}

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }
    if (/^```/.test(line.trim())) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i]!.trim())) buf.push(lines[i++]!);
      i++;
      blocks.push({ kind: "code", text: buf.join("\n") });
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      blocks.push({ kind: "heading", level: h[1]!.length, text: h[2]!.trim() });
      i++;
      continue;
    }
    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
      blocks.push({ kind: "rule" });
      i++;
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]!)) {
      const header = splitRow(line);
      const align = splitRow(lines[i + 1]!).map((c) =>
        c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : c.startsWith(":") ? "left" : null,
      );
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i]!.includes("|") && lines[i]!.trim()) rows.push(splitRow(lines[i++]!));
      blocks.push({ kind: "table", header, align, rows });
      continue;
    }
    const li = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      const ordered = /\d/.test(li[1]!);
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]!);
        if (m) {
          items.push(m[2]!);
          i++;
        } else if (lines[i]!.trim() && /^\s{2,}/.test(lines[i]!) && items.length) {
          items[items.length - 1] += ` ${lines[i]!.trim()}`;
          i++;
        } else break;
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }
    const buf: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i]!.trim() &&
      !/^(#{1,4})\s|^```|^\s*([-*+]|\d+[.)])\s/.test(lines[i]!) &&
      !(lines[i]!.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]!))
    ) {
      buf.push(lines[i++]!);
    }
    blocks.push({ kind: "para", text: buf.join("\n") });
  }
  return blocks;
}

/** Inline: `code`, **bold**, *italic* / _italic_. Unclosed markers render literally. */
export function renderInline(text: string, keyPrefix = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(__[^_]+__)|(\*[^*\s][^*]*\*)|((?<![A-Za-z0-9])_[^_\s][^_]*_(?![A-Za-z0-9]))/g;
  let last = 0;
  let k = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyPrefix}-${k++}`;
    if (m[1]) out.push(<code key={key} className="rounded-md bg-surface-3 px-1.5 py-0.5 font-mono text-[0.86em] text-ink">{tok.slice(1, -1)}</code>);
    else if (m[2] || m[3]) out.push(<strong key={key} className="font-semibold text-ink">{renderInline(tok.slice(2, -2), key)}</strong>);
    else out.push(<em key={key}>{renderInline(tok.slice(1, -1), key)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const NUMERIC_CELL = /^[−\-+]?\s*(AED\s*)?[−\-+]?[\d,]+(\.\d+)?\s*(%|x|pp|K|M|B|days?)?$/i;

function isNumericCell(s: string): boolean {
  const plain = s.replace(/\*\*/g, "").trim();
  return plain !== "" && NUMERIC_CELL.test(plain);
}

export function Markdown({ text, className }: { text: string; className?: string }) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return (
    <div className={cn("space-y-3 text-[14.5px] leading-[1.65] text-ink-2", className)}>
      {blocks.map((b, bi) => {
        const key = `b${bi}`;
        switch (b.kind) {
          case "heading":
            return (
              <p key={key} className={cn("font-semibold tracking-[-0.01em] text-ink", b.level <= 2 ? "pt-1 text-[16px]" : "text-[14.5px]")}>
                {renderInline(b.text, key)}
              </p>
            );
          case "para":
            return (
              <p key={key}>
                {b.text.split("\n").map((ln, li) => (
                  <Fragment key={li}>
                    {li ? <br /> : null}
                    {renderInline(ln, `${key}-${li}`)}
                  </Fragment>
                ))}
              </p>
            );
          case "list": {
            const Tag = b.ordered ? "ol" : "ul";
            return (
              <Tag key={key} className={cn("space-y-1 pl-5", b.ordered ? "list-decimal" : "list-disc marker:text-ink-3")}>
                {b.items.map((it, ii) => (
                  <li key={ii} className="pl-1">
                    {renderInline(it, `${key}-${ii}`)}
                  </li>
                ))}
              </Tag>
            );
          }
          case "code":
            return (
              <pre key={key} className="scrollbar-thin overflow-x-auto rounded-xl bg-surface-3 p-3 font-mono text-[12.5px] leading-5 text-ink">
                {b.text}
              </pre>
            );
          case "rule":
            return <hr key={key} className="border-line" />;
          case "table": {
            const numericCol = b.header.map((_, ci) => b.rows.length > 0 && b.rows.every((r) => !r[ci] || isNumericCell(r[ci]!)));
            const alignOf = (ci: number) => b.align[ci] ?? (numericCol[ci] ? "right" : "left");
            return (
              <div key={key} className="scrollbar-thin -mx-1 overflow-x-auto px-1">
                <table className="w-full min-w-max border-separate border-spacing-0 overflow-hidden rounded-xl text-[13px] ring-1 ring-line">
                  <thead>
                    <tr className="bg-surface-2">
                      {b.header.map((h, ci) => (
                        <th
                          key={ci}
                          scope="col"
                          className={cn(
                            "border-b border-line px-3 py-2 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-3",
                            alignOf(ci) === "right" ? "text-right" : alignOf(ci) === "center" ? "text-center" : "text-left",
                          )}
                        >
                          {renderInline(h, `${key}-h${ci}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, ri) => (
                      <tr key={ri} className="bg-surface transition-colors hover:bg-surface-2">
                        {b.header.map((_, ci) => (
                          <td
                            key={ci}
                            className={cn(
                              "px-3 py-2 text-ink",
                              ri < b.rows.length - 1 && "border-b border-line",
                              numericCol[ci] && "tabular whitespace-nowrap",
                              alignOf(ci) === "right" ? "text-right" : alignOf(ci) === "center" ? "text-center" : "text-left",
                            )}
                          >
                            {renderInline(r[ci] ?? "", `${key}-${ri}-${ci}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
        }
      })}
    </div>
  );
}
