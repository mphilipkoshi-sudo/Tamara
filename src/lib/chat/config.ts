import "server-only";

/** Model for Ask Tamra. Override with CHAT_MODEL. */
export const CHAT_MODEL = process.env.CHAT_MODEL || "claude-opus-5-5";

/** True when the Anthropic SDK can find credentials (ANTHROPIC_API_KEY, else ANTHROPIC_AUTH_TOKEN). */
export function isChatConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}
