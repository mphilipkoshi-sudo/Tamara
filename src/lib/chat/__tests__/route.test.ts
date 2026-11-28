// The /api/chat route handler with auth and audit mocked, and a local mock Messages API (no real model).
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const SOURCE_DB = path.resolve(process.cwd(), "data/tamra.db");
const hasDb = existsSync(SOURCE_DB);
const dir = mkdtempSync(path.join(tmpdir(), "tamra-route-test-"));
if (hasDb) copyFileSync(SOURCE_DB, path.join(dir, "tamra.db"));
process.env.DATABASE_URL = `file:${path.join(dir, "tamra.db")}`;

const auth = vi.hoisted(() => ({ result: null as unknown }));
const logged = vi.hoisted(() => [] as { type: string; detail?: Record<string, unknown> }[]);
vi.mock("@/lib/auth", () => ({
  requireApiUser: vi.fn(async () => auth.result),
  clientIp: () => "127.0.0.1",
}));
vi.mock("@/lib/audit", () => ({
  logEvent: vi.fn(async (e: { type: string; detail?: Record<string, unknown> }) => {
    logged.push(e);
    return true;
  }),
}));

const ceo = { id: "u-ceo", email: "ceo@example.test", name: "CEO", role: "ceo", ownerId: null, portal: "ceo" };
let server: Server;

beforeAll(async () => {
  server = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.writeHead(200, { "content-type": "text/event-stream" });
      const ev = [
        { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
        { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "I don't know." } },
        { type: "content_block_stop", index: 0 },
        { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 3 } },
        { type: "message_stop" },
      ];
      for (const e of ev) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
      res.end();
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server?.close();
  rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => {
  auth.result = ceo;
  logged.length = 0;
});

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost:3000/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost:3000", origin: "http://localhost:3000", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe.skipIf(!hasDb)("POST /api/chat", () => {
  it("passes through the auth guard's 401/403", async () => {
    const { POST } = await import("@/app/api/chat/route");
    auth.result = Response.json({ error: "forbidden" }, { status: 403 });
    const res = await POST(post({ messages: [{ role: "user", content: "hi" }] }));
    expect(res.status).toBe(403);
  });

  it("returns a clear 503 when no API key is configured", async () => {
    const { POST } = await import("@/app/api/chat/route");
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_AUTH_TOKEN;
    const res = await POST(post({ messages: [{ role: "user", content: "hi" }] }));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toBe("chat_unavailable");
    expect(body.message).toMatch(/ANTHROPIC_API_KEY/);
  });

  it("refuses cross-site posts and invalid bodies", async () => {
    process.env.ANTHROPIC_API_KEY = "test-key-not-real";
    const { POST } = await import("@/app/api/chat/route");
    expect((await POST(post({ messages: [{ role: "user", content: "hi" }] }, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await POST(post("not json"))).status).toBe(400);
    expect((await POST(post({ messages: [] }))).status).toBe(400);
    expect((await POST(post({ messages: [{ role: "assistant", content: "x" }] }))).status).toBe(400);
    expect((await POST(post({ messages: [{ role: "user", content: "x".repeat(2001) }] }))).status).toBe(400);
    expect((await POST(post({ messages: [{ role: "system", content: "x" }] }))).status).toBe(400);
    expect((await POST(post({ messages: [{ role: "user", content: "x" }], extra: 1 }))).status).toBe(400);
  });

  it("streams SSE events and logs the question (not the answer)", async () => {
    process.env.ANTHROPIC_API_KEY = "test-key-not-real";
    const { POST } = await import("@/app/api/chat/route");
    const res = await POST(post({ messages: [{ role: "user", content: "What is our cash runway?" }] }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/text\/event-stream/);
    const text = await res.text();
    const events = text
      .split("\n\n")
      .filter((f) => f.startsWith("data:"))
      .map((f) => JSON.parse(f.slice(5)));
    expect(events[0]).toMatchObject({ type: "start", model: "claude-opus-5-5" });
    expect(events.filter((e) => e.type === "text").map((e) => e.delta).join("")).toBe("I don't know.");
    expect(events[events.length - 1]).toMatchObject({ type: "done" });
    const log = logged.find((l) => l.type === "chat_question");
    expect(log?.detail).toMatchObject({ question: "What is our cash runway?", tools: [], outcome: "answered" });
    expect(JSON.stringify(log)).not.toContain("I don't know");
  });
});

describe("Markdown renderer", () => {
  it("renders GFM tables with right-aligned numbers, bold and no raw HTML", async () => {
    const { Markdown, parseMarkdown } = await import("@/components/chat/Markdown");
    const md = "**AED 1,234** overdue.\n\n| Customer | Amount |\n|---|---|\n| Acme <b>x</b> | AED 1,000 |\n| Beta | AED 234 |\n\n- one\n- two";
    const blocks = parseMarkdown(md);
    expect(blocks.map((b) => b.kind)).toEqual(["para", "table", "list"]);
    const html = renderToStaticMarkup(createElement(Markdown, { text: md }));
    expect(html).toContain("<strong");
    expect(html).toContain("<table");
    expect(html).toMatch(/text-right[^>]*>AED 1,000/);
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).not.toContain("<b>x</b>");
  });

  it("keeps snake_case words intact", async () => {
    const { renderInline } = await import("@/components/chat/Markdown");
    const html = renderToStaticMarkup(createElement("p", null, ...renderInline("owner_id and close_date stay plain, _this_ is italic")));
    expect(html).toContain("owner_id and close_date");
    expect(html).toContain("<em>this</em>");
  });
});
