import { createOpenAICompatibleClient } from "./client";
import type { ChatClient } from "./types";

/**
 * Request settings every caller must send (eval script and translate endpoint),
 * so production behaves like what the eval measured (ADR-0006).
 * - DeepSeek turns thinking ON unless it is disabled, and ignores temperature
 *   while thinking. v1 uses the chat (non-reasoning) mode.
 * - DeepSeek recommends temperature 1.3 for translation.
 * - The reply is JSON (translation plus pinyin segments, ADR-0008). max_tokens
 *   keeps it from being cut off: a 4,000-character source can yield about 4,000
 *   Chinese characters, roughly 3,000 segments at about 20 tokens each. The
 *   model allows up to 384K, and only tokens actually produced are billed.
 */
export const TRANSLATION_TEMPERATURE = 1.3;
/** Explanations and word finding: at 1.3 the English sometimes came out garbled (ADR-0016). */
export const ASSIST_TEMPERATURE = 0.3;
export const MAX_OUTPUT_TOKENS = 65_536;
export const PROVIDER_EXTRA_BODY = {
  thinking: { type: "disabled" },
  response_format: { type: "json_object" },
  max_tokens: MAX_OUTPUT_TOKENS,
} as const;

export type LlmEnv = Record<string, string | undefined>;

export class MissingConfigError extends Error {
  constructor(readonly variable: string) {
    super(`Missing ${variable}. Set it in .env (see .env.example).`);
    this.name = "MissingConfigError";
  }
}

function required(env: LlmEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new MissingConfigError(name);
  return value;
}

/** Builds the chat client from LLM_BASE_URL, LLM_API_KEY and LLM_MODEL. */
export function createChatClientFromEnv(
  env: LlmEnv,
  options: { fetch?: typeof fetch; temperature?: number } = {},
): ChatClient {
  return createOpenAICompatibleClient({
    baseUrl: required(env, "LLM_BASE_URL"),
    apiKey: required(env, "LLM_API_KEY"),
    model: required(env, "LLM_MODEL"),
    temperature: options.temperature ?? TRANSLATION_TEMPERATURE,
    extraBody: PROVIDER_EXTRA_BODY,
    fetch: options.fetch,
  });
}
