"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatErrorBody, ChatEvent } from "@/lib/chat/types";
import { CHAT_LIMITS } from "@/lib/chat/types";

export interface TraceStep {
  id: string;
  name: string;
  label: string;
  sql?: string;
  input?: Record<string, unknown>;
  status: "running" | "ok" | "error";
  rowCount?: number;
  truncated?: boolean;
  ms?: number;
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** Assistant only. */
  status?: "streaming" | "done" | "error" | "stopped";
  steps?: TraceStep[];
  /** Notes the model wrote between tool calls. */
  notes?: string[];
  statusText?: string;
  error?: { code: string; message: string };
  note?: string;
  asOf?: string;
  startedAt?: number;
  finishedAt?: number;
}

const STORAGE_KEY = "tamra.askTamra.v1";

function load(): ChatMessage[] {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessage[];
    if (!Array.isArray(parsed)) return [];
    // A reload mid-stream leaves a half answer: mark it stopped.
    return parsed.map((m) => (m.status === "streaming" ? { ...m, status: "stopped" as const } : m));
  } catch {
    return [];
  }
}

function save(messages: ChatMessage[]) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
  } catch {
    /* storage blocked or full: the conversation still works in memory */
  }
}

let seq = 0;
const uid = () => `${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** Conversation state, streaming and persistence for Ask Tamra. Shared by the page and the floating launcher. */
export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const busy = messages.some((m) => m.status === "streaming");

  useEffect(() => {
    setMessages(load());
    setHydrated(true);
    // Another view (page vs launcher) may have written the conversation.
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setMessages(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (hydrated) save(messages);
  }, [messages, hydrated]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const patch = useCallback((id: string, fn: (m: ChatMessage) => ChatMessage) => {
    setMessages((all) => all.map((m) => (m.id === id ? fn(m) : m)));
  }, []);

  const send = useCallback(
    async (question: string, base?: ChatMessage[]) => {
      const q = question.trim().slice(0, CHAT_LIMITS.maxQuestionChars);
      if (!q || busy) return;
      const prior = base ?? messages;
      const userMsg: ChatMessage = { id: uid(), role: "user", content: q };
      const botId = uid();
      const botMsg: ChatMessage = {
        id: botId,
        role: "assistant",
        content: "",
        status: "streaming",
        steps: [],
        notes: [],
        statusText: "Thinking",
        startedAt: Date.now(),
      };

      // History: completed text turns only, newest last, within the server's limits.
      const history = [...prior, userMsg]
        .filter((m) => m.role === "user" || (m.status === "done" && m.content.trim()))
        .map((m) => ({
          role: m.role,
          content: m.content.slice(0, m.role === "user" ? CHAT_LIMITS.maxQuestionChars : CHAT_LIMITS.maxAssistantChars),
        }))
        .slice(-(CHAT_LIMITS.maxMessages - 1));

      setMessages([...prior, userMsg, botMsg]);
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      const fail = (code: string, message: string) =>
        patch(botId, (m) => ({ ...m, status: "error", error: { code, message }, statusText: undefined, finishedAt: Date.now() }));

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ messages: history }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          let body: ChatErrorBody | null = null;
          try {
            body = (await res.json()) as ChatErrorBody;
          } catch {
            /* not JSON */
          }
          if (res.status === 401) return fail("auth", "Your session has ended. Sign in again to keep asking.");
          if (res.status === 503) return fail("unavailable", body?.message ?? "Ask Tamra is not available right now.");
          return fail(body?.error ?? "http", body?.message ?? `The request failed (${res.status}).`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        let finished = false;
        const handle = (e: ChatEvent) => {
          switch (e.type) {
            case "start":
              patch(botId, (m) => ({ ...m, asOf: e.asOf }));
              break;
            case "status":
              patch(botId, (m) => ({ ...m, statusText: e.text }));
              break;
            case "text":
              patch(botId, (m) => ({ ...m, content: m.content + e.delta, statusText: undefined }));
              break;
            case "interim":
              patch(botId, (m) => ({
                ...m,
                notes: m.content.trim() ? [...(m.notes ?? []), m.content.trim()] : m.notes,
                content: "",
              }));
              break;
            case "tool_start":
              patch(botId, (m) => ({
                ...m,
                statusText: e.label,
                steps: [...(m.steps ?? []), { id: e.id, name: e.name, label: e.label, sql: e.sql, input: e.input, status: "running" }],
              }));
              break;
            case "tool_end":
              patch(botId, (m) => ({
                ...m,
                steps: (m.steps ?? []).map((s) =>
                  s.id === e.id
                    ? { ...s, status: e.ok ? "ok" : "error", rowCount: e.rowCount, truncated: e.truncated, ms: e.ms, error: e.error }
                    : s,
                ),
              }));
              break;
            case "done":
              finished = true;
              patch(botId, (m) => ({ ...m, status: "done", statusText: undefined, note: e.note, finishedAt: Date.now() }));
              break;
            case "error":
              finished = true;
              fail(e.code, e.message);
              break;
          }
        };

        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let idx: number;
          while ((idx = buf.indexOf("\n\n")) >= 0) {
            const frame = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            for (const line of frame.split("\n")) {
              if (!line.startsWith("data:")) continue;
              try {
                handle(JSON.parse(line.slice(5).trim()) as ChatEvent);
              } catch {
                /* ignore a malformed frame */
              }
            }
          }
        }
        if (!finished) fail("upstream", "The answer was interrupted. Please ask again.");
      } catch (err) {
        if (ctrl.signal.aborted) {
          patch(botId, (m) => ({ ...m, status: "stopped", statusText: undefined, finishedAt: Date.now() }));
        } else {
          fail("network", "Could not reach the server. Check your connection and try again.");
        }
        void err;
      } finally {
        if (abortRef.current === ctrl) abortRef.current = null;
      }
    },
    [busy, messages, patch],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  /** Ask the last question again (after an error or stop). */
  const retry = useCallback(() => {
    const i = messages.map((m) => m.role).lastIndexOf("user");
    if (i < 0 || busy) return;
    void send(messages[i]!.content, messages.slice(0, i));
  }, [busy, messages, send]);

  return { messages, busy, hydrated, send, stop, reset, retry };
}
