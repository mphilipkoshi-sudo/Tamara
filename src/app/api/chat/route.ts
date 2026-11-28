// POST /api/chat — "Ask Tamra" (CEO only). Streams Server-Sent Events: tool progress, answer text, done/error.
// The agentic tool loop runs here on the server; the browser only ever receives the answer and the trace.
import { z } from "zod";
import { logEvent } from "@/lib/audit";
import { clientIp, requireApiUser } from "@/lib/auth";
import { getDataAsOf } from "@/lib/data";
import { isChatConfigured, MAX_TOOL_TURNS, runChatTurn } from "@/lib/chat/agent";
import { CHAT_LIMITS, type ChatEvent } from "@/lib/chat/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z
  .object({
    messages: z
      .array(
        z.discriminatedUnion("role", [
          z.object({ role: z.literal("user"), content: z.string().trim().min(1).max(CHAT_LIMITS.maxQuestionChars) }),
          z.object({ role: z.literal("assistant"), content: z.string().trim().min(1).max(CHAT_LIMITS.maxAssistantChars) }),
        ]),
      )
      .min(1)
      .max(CHAT_LIMITS.maxMessages),
  })
  .strict()
  .refine((b) => b.messages[b.messages.length - 1]!.role === "user", { message: "The last message must be the question." });

function jsonError(status: number, error: string, message: string) {
  return Response.json({ error, message }, { status, headers: { "cache-control": "no-store" } });
}

function sameOrigin(req: Request): boolean {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const src = req.headers.get("origin") ?? req.headers.get("referer");
  if (!host || !src) return false;
  try {
    return new URL(src).host === host;
  } catch {
    return false;
  }
}

/** Merge consecutive same-role turns (e.g. after a failed answer) so the history alternates. */
function normalise(messages: { role: "user" | "assistant"; content: string }[]) {
  const out: { role: "user" | "assistant"; content: string }[] = [];
  for (const m of messages) {
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content += `\n\n${m.content}`;
    else out.push({ ...m });
  }
  while (out.length && out[0]!.role !== "user") out.shift();
  return out;
}

export async function POST(req: Request) {
  const user = await requireApiUser(["ceo"]);
  if (user instanceof Response) return user;
  if (!sameOrigin(req)) return jsonError(403, "forbidden", "Cross-site request refused.");

  if (!isChatConfigured()) {
    return jsonError(
      503,
      "chat_unavailable",
      "The server has no ANTHROPIC_API_KEY yet. Your administrator can add it in the deployment settings; nothing else needs to change.",
    );
  }

  let body: z.infer<typeof Body>;
  try {
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return jsonError(400, "invalid_request", parsed.error.issues[0]?.message ?? "Invalid request.");
    body = parsed.data;
  } catch {
    return jsonError(400, "invalid_request", "Request body must be JSON.");
  }

  const history = normalise(body.messages);
  const question = history[history.length - 1]!.content;
  const asOf = await getDataAsOf();
  const ip = clientIp(req.headers);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const emit = (e: ChatEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
        } catch {
          closed = true;
        }
      };
      // Keep proxies from timing out a long tool round.
      const ping = setInterval(() => {
        if (!closed) {
          try {
            controller.enqueue(encoder.encode(`: ping\n\n`));
          } catch {
            closed = true;
          }
        }
      }, 15_000);

      const t0 = Date.now();
      let outcome = "error";
      let tools: string[] = [];
      let sqlCount = 0;
      let turns = 0;
      try {
        const r = await runChatTurn({ user, asOf, history, emit, signal: req.signal });
        outcome = r.outcome;
        tools = r.toolsUsed;
        sqlCount = r.sqlCount;
        turns = r.turns;
      } catch (err) {
        console.error("[chat] unexpected failure", err);
        emit({ type: "error", code: "internal", message: "Something went wrong on our side. Please try again." });
      } finally {
        clearInterval(ping);
        // Log the question and what was used to answer it, never the answer itself.
        await logEvent({
          userId: user.id,
          type: "chat_question",
          detail: {
            question: question.slice(0, 1000),
            tools,
            sqlQueries: sqlCount,
            modelTurns: turns,
            maxToolRounds: MAX_TOOL_TURNS,
            outcome,
            dataAsOf: asOf,
            ms: Date.now() - t0,
          },
          ip,
        });
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            /* already closed by the client */
          }
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
