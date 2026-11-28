// Exercises the agentic loop against a LOCAL MOCK of the Messages API (scripted SSE), not the real model.
// It checks request shape, tool execution, the tool-round cap and the events the route streams. Needs data/tamra.db.
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/contracts";
import type { ChatEvent } from "../types";

vi.mock("server-only", () => ({}));

const SOURCE_DB = path.resolve(process.cwd(), "data/tamra.db");
const hasDb = existsSync(SOURCE_DB);
const dir = mkdtempSync(path.join(tmpdir(), "tamra-agent-test-"));
if (hasDb) copyFileSync(SOURCE_DB, path.join(dir, "tamra.db"));
process.env.DATABASE_URL = `file:${path.join(dir, "tamra.db")}`;

type Body = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let requests: { body: Body; headers: IncomingMessage["headers"] }[] = [];
let script: (body: Body, n: number) => string[] = () => [];
let server: Server;

function sse(events: object[]): string[] {
  return events.map((e) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`);
}
const start = { type: "message_start", message: { id: "msg_x", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } };
const end = (stop: string) => [
  { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 3 } },
  { type: "message_stop" },
];
const toolTurn = (id: string, input: object) =>
  sse([
    start,
    { type: "content_block_start", index: 0, content_block: { type: "tool_use", id, name: "run_sql", input: {} } },
    { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } },
    { type: "content_block_stop", index: 0 },
    ...end("tool_use"),
  ]);
const textTurn = (text: string) =>
  sse([
    start,
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: text.slice(0, 5) } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: text.slice(5) } },
    { type: "content_block_stop", index: 0 },
    ...end("end_turn"),
  ]);

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw) as Body;
      requests.push({ body, headers: req.headers });
      res.writeHead(200, { "content-type": "text/event-stream" });
      for (const chunk of script(body, requests.length)) res.write(chunk);
      res.end();
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.ANTHROPIC_API_KEY = "test-key-not-real";
});

afterAll(() => {
  server?.close();
  rmSync(dir, { recursive: true, force: true });
});

const ceo: SessionUser = { id: "u-ceo", email: "ceo@example.test", name: "CEO", role: "ceo", ownerId: null };

async function run(question: string) {
  const { runChatTurn } = await import("../agent");
  const events: ChatEvent[] = [];
  const result = await runChatTurn({ user: ceo, asOf: "2026-11-26", history: [{ role: "user", content: question }], emit: (e) => events.push(e) });
  return { events, result };
}

describe.skipIf(!hasDb)("runChatTurn against a mock Messages API", () => {
  it("runs a SQL tool, feeds the exact result back, then streams the answer", async () => {
    requests = [];
    script = (_b, n) =>
      n === 1 ? toolTurn("toolu_1", { sql: "SELECT COUNT(*) AS deals FROM deals", purpose: "Count deals" }) : textTurn("There are **3,307** deals.");
    const { events, result } = await run("How many deals do we have?");

    expect(requests).toHaveLength(2);
    const first = requests[0]!.body;
    expect(first.model).toBe("claude-opus-5-5");
    expect(first.stream).toBe(true);
    expect(first.thinking).toEqual({ type: "adaptive" });
    expect(first.fallbacks).toBe("default");
    expect(String(requests[0]!.headers["anthropic-beta"])).toContain("server-side-fallback-2026-07-01");
    expect(first.system[0].cache_control).toEqual({ type: "ephemeral" });
    expect(first.system[1].text).toContain("2026-11-26");
    expect(first.tools.map((t: { name: string }) => t.name)).toContain("run_sql");

    // The tool result sent back holds the real count from the DB.
    const second = requests[1]!.body;
    const toolResult = second.messages[2].content[0];
    expect(toolResult.type).toBe("tool_result");
    expect(toolResult.tool_use_id).toBe("toolu_1");
    expect(JSON.parse(toolResult.content).rows).toEqual([[3307]]);

    const types = events.map((e) => e.type);
    expect(types[0]).toBe("start");
    expect(types).toContain("tool_start");
    expect(types).toContain("tool_end");
    expect(types[types.length - 1]).toBe("done");
    const end = events.find((e) => e.type === "tool_end") as Extract<ChatEvent, { type: "tool_end" }>;
    expect(end).toMatchObject({ ok: true, rowCount: 1, name: "run_sql" });
    const text = events.filter((e) => e.type === "text").map((e) => (e as { delta: string }).delta).join("");
    expect(text).toBe("There are **3,307** deals.");
    expect(result).toMatchObject({ outcome: "answered", sqlCount: 1, turns: 2, toolsUsed: ["run_sql"] });
  });

  it("returns rejected SQL to the model as an error result instead of failing", async () => {
    requests = [];
    script = (_b, n) => (n === 1 ? toolTurn("toolu_2", { sql: "SELECT * FROM users", purpose: "x" }) : textTurn("I don't know."));
    const { events } = await run("List the users");
    const toolResult = requests[1]!.body.messages[2].content[0];
    expect(toolResult.is_error).toBe(true);
    expect(JSON.parse(toolResult.content).error).toMatch(/not available/);
    expect(events.find((e) => e.type === "tool_end")).toMatchObject({ ok: false });
  });

  it("caps tool rounds at 8 and forces a final answer", async () => {
    requests = [];
    script = (b, n) => (b.tool_choice?.type === "none" ? textTurn("Final answer.") : toolTurn(`toolu_l${n}`, { sql: "SELECT 1", purpose: "loop" }));
    const { result } = await run("Loop forever");
    expect(requests).toHaveLength(9);
    expect(requests[8]!.body.tool_choice).toEqual({ type: "none" });
    expect(result.sqlCount).toBe(8);
    expect(result.outcome).toBe("tool_budget");
  });

  it("maps API errors to a friendly error event", async () => {
    requests = [];
    const { runChatTurn } = await import("../agent");
    const events: ChatEvent[] = [];
    const prev = process.env.ANTHROPIC_BASE_URL;
    // A server that answers 401.
    const bad = createServer((_q, s) => {
      s.writeHead(401, { "content-type": "application/json" });
      s.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }));
    });
    await new Promise<void>((r) => bad.listen(0, "127.0.0.1", r));
    // The client is cached, so point the cached instance's baseURL at the bad server via a fresh module.
    vi.resetModules();
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(bad.address() as AddressInfo).port}`;
    const fresh = await import("../agent");
    const r = await fresh.runChatTurn({ user: ceo, asOf: "2026-11-26", history: [{ role: "user", content: "hi" }], emit: (e) => events.push(e) });
    bad.close();
    process.env.ANTHROPIC_BASE_URL = prev;
    expect(r.outcome).toBe("error");
    expect(events[events.length - 1]).toMatchObject({ type: "error", code: "auth" });
    void runChatTurn;
  });
});
