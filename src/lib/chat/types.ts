// Shared, client-safe types for the "Ask Tamra" chat stream (no server imports here).

/** One server-sent event on the /api/chat stream (`data: <json>\n\n`). */
export type ChatEvent =
  | { type: "start"; asOf: string; model: string }
  /** Short progress line ("Thinking", "Writing the answer"). */
  | { type: "status"; text: string }
  /** The model asked for a tool. `sql` is set for run_sql. */
  | { type: "tool_start"; id: string; name: string; label: string; sql?: string; input?: Record<string, unknown> }
  | {
      type: "tool_end";
      id: string;
      name: string;
      ok: boolean;
      rowCount: number;
      truncated: boolean;
      ms: number;
      error?: string;
    }
  /** Streamed answer text. */
  | { type: "text"; delta: string }
  /**
   * The text streamed so far in this turn was a note before a tool call, not the answer.
   * The client moves it into the "How I got this" trace and starts the answer again.
   */
  | { type: "interim" }
  | { type: "done"; stopReason: string; turns: number; toolCalls: number; note?: string }
  | { type: "error"; code: ChatErrorCode; message: string };

export type ChatErrorCode =
  | "unavailable"
  | "auth"
  | "rate_limited"
  | "overloaded"
  | "refusal"
  | "bad_request"
  | "upstream"
  | "internal";

/** Body of POST /api/chat. Only plain text turns travel; tool traces stay on the server. */
export interface ChatRequestBody {
  messages: { role: "user" | "assistant"; content: string }[];
}

/** Error body of a non-stream response (401/403/400/503). */
export interface ChatErrorBody {
  error: string;
  message?: string;
}

export const CHAT_LIMITS = {
  maxMessages: 24,
  maxQuestionChars: 2000,
  maxAssistantChars: 12000,
} as const;
