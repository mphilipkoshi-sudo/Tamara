import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import type { SessionUser } from "@/lib/contracts";
import { CHAT_MODEL } from "./config";
import { asOfBlock, SYSTEM_PROMPT } from "./prompt";
import { CHAT_TOOLS, executeTool, toolLabel } from "./tools";
import type { ChatErrorCode, ChatEvent } from "./types";

/** Opus 5.5 defaults to medium; exact figures from multi-step SQL benefit from high. */
const CHAT_EFFORT = (["low", "medium", "high", "xhigh", "max"] as const).find((e) => e === process.env.CHAT_EFFORT) ?? "high";
export const MAX_TOOL_TURNS = 8;
const MAX_TOKENS = 64000;

export interface ChatTurnInput {
  user: SessionUser;
  asOf: string;
  /** Plain-text history, oldest first, ending with the user's question. */
  history: { role: "user" | "assistant"; content: string }[];
  emit: (e: ChatEvent) => void;
  signal?: AbortSignal;
}

export interface ChatTurnResult {
  toolsUsed: string[];
  sqlCount: number;
  turns: number;
  outcome: "answered" | "refused" | "error" | "aborted" | "tool_budget" | "max_tokens";
  errorCode?: ChatErrorCode;
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  // Credentials from the environment (ANTHROPIC_API_KEY); never hardcoded.
  if (!client) client = new Anthropic({ maxRetries: 2, timeout: 120_000 });
  return client;
}

/**
 * The agentic tool loop, run server-side. Streams text and tool progress through `emit`.
 * At most MAX_TOOL_TURNS rounds of tool calls; the round after that must answer with what it has.
 */
export { CHAT_MODEL, isChatConfigured } from "./config";

export async function runChatTurn({ user, asOf, history, emit, signal }: ChatTurnInput): Promise<ChatTurnResult> {
  const result: ChatTurnResult = { toolsUsed: [], sqlCount: 0, turns: 0, outcome: "answered" };
  const messages: Anthropic.Beta.BetaMessageParam[] = history.map((m) => ({ role: m.role, content: m.content }));
  const system: Anthropic.Beta.BetaTextBlockParam[] = [
    { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
    { type: "text", text: asOfBlock(asOf) },
  ];
  emit({ type: "start", asOf, model: CHAT_MODEL });

  let toolRounds = 0;
  let jsonRetries = 0;
  for (;;) {
    if (signal?.aborted) {
      result.outcome = "aborted";
      return result;
    }
    const finalRound = toolRounds >= MAX_TOOL_TURNS;
    emit({ type: "status", text: toolRounds === 0 ? "Thinking" : finalRound ? "Writing the answer" : "Reading the results" });
    result.turns++;

    let message: Anthropic.Beta.BetaMessage;
    let streamedText = false;
    try {
      const stream = getClient().beta.messages.stream(
        {
          model: CHAT_MODEL,
          max_tokens: MAX_TOKENS,
          system,
          messages,
          tools: CHAT_TOOLS,
          tool_choice: finalRound ? { type: "none" } : { type: "auto" },
          thinking: { type: "adaptive" },
          output_config: { effort: CHAT_EFFORT },
          // Server-side refusal fallback (routes by refusal category).
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        },
        { signal },
      );
      stream.on("text", (delta) => {
        streamedText = true;
        emit({ type: "text", delta });
      });
      message = await stream.finalMessage();
      jsonRetries = 0;
    } catch (err) {
      if (signal?.aborted || err instanceof Anthropic.APIUserAbortError) {
        result.outcome = "aborted";
        return result;
      }
      if (err instanceof Anthropic.APIError) {
        const { code, text } = describeApiError(err);
        emit({ type: "error", code, message: text });
        result.outcome = "error";
        result.errorCode = code;
        return result;
      }
      // Unparseable streamed tool input, or a dropped connection: re-issue the turn a couple of times.
      if (jsonRetries++ < 2 && !streamedText) {
        result.turns--;
        continue;
      }
      emit({ type: "error", code: "upstream", message: "The connection to the model dropped. Please ask again." });
      result.outcome = "error";
      result.errorCode = "upstream";
      return result;
    }

    if (message.stop_reason === "refusal") {
      emit({ type: "error", code: "refusal", message: "I can't help with that request." });
      result.outcome = "refused";
      return result;
    }

    if (message.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: message.content as Anthropic.Beta.BetaContentBlockParam[] });
      continue;
    }

    const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (toolUses.length === 0) {
      const note =
        message.stop_reason === "max_tokens" ? "The answer hit the length limit and may be cut off." : undefined;
      if (message.stop_reason === "max_tokens") result.outcome = "max_tokens";
      if (finalRound && result.outcome === "answered") result.outcome = "tool_budget";
      emit({ type: "done", stopReason: message.stop_reason ?? "end_turn", turns: result.turns, toolCalls: result.toolsUsed.length, note });
      return result;
    }

    // A tool input cut off at max_tokens can still parse; never run it.
    if (message.stop_reason === "max_tokens") {
      emit({ type: "error", code: "upstream", message: "The model's request was cut off. Please ask again, more narrowly." });
      result.outcome = "max_tokens";
      return result;
    }

    if (streamedText) emit({ type: "interim" });
    messages.push({ role: "assistant", content: message.content as Anthropic.Beta.BetaContentBlockParam[] });

    const toolResults = await Promise.all(
      toolUses.map(async (tu): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
        const input = (tu.input ?? {}) as Record<string, unknown>;
        emit({
          type: "tool_start",
          id: tu.id,
          name: tu.name,
          label: toolLabel(tu.name, input),
          sql: tu.name === "run_sql" && typeof input.sql === "string" ? input.sql : undefined,
          input: tu.name === "run_sql" ? undefined : input,
        });
        const run = await executeTool(user, tu.name, input);
        result.toolsUsed.push(tu.name);
        if (tu.name === "run_sql") result.sqlCount++;
        emit({
          type: "tool_end",
          id: tu.id,
          name: tu.name,
          ok: run.ok,
          rowCount: run.rowCount,
          truncated: run.truncated,
          ms: run.ms,
          error: run.error,
        });
        return { type: "tool_result", tool_use_id: tu.id, content: run.content, ...(run.ok ? {} : { is_error: true }) };
      }),
    );
    messages.push({ role: "user", content: toolResults });
    toolRounds++;
  }
}

function describeApiError(err: InstanceType<typeof Anthropic.APIError>): { code: ChatErrorCode; text: string } {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return { code: "auth", text: "The AI service rejected the dashboard's API key. Ask your administrator to check ANTHROPIC_API_KEY." };
  }
  if (err instanceof Anthropic.RateLimitError) {
    return { code: "rate_limited", text: "The AI service is busy (rate limit). Please try again in a minute." };
  }
  if (err instanceof Anthropic.BadRequestError) {
    return { code: "bad_request", text: "The AI service could not process this conversation. Start a new chat and try again." };
  }
  if (err instanceof Anthropic.InternalServerError || err.status === 529) {
    return { code: "overloaded", text: "The AI service is temporarily unavailable. Please try again shortly." };
  }
  return { code: "upstream", text: `The AI service returned an error${err.status ? ` (${err.status})` : ""}. Please try again.` };
}
