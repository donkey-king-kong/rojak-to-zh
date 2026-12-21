import { createOpenAICompatibleClient } from "./client";
import type { ChatClient } from "./types";

/**
 * Request settings every caller must send (eval script and translate endpoint),
 * so production behaves like what the eval measured (ADR-0006).
 * - DeepSeek turns thinking ON unless it is disabled, and ignores temperature
 *   while thinking. v1 uses the chat (non-reasoning) mode.
 * - DeepSeek recommends temperature 1.3 for translation.
 */
export const TRANSLATION_TEMPERATURE = 1.3;
export const PROVIDER_EXTRA_BODY = { thinking: { type: "disabled" } } as const;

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
  options: { fetch?: typeof fetch } = {},
): ChatClient {
  return createOpenAICompatibleClient({
    baseUrl: required(env, "LLM_BASE_URL"),
    apiKey: required(env, "LLM_API_KEY"),
    model: required(env, "LLM_MODEL"),
    temperature: TRANSLATION_TEMPERATURE,
    extraBody: PROVIDER_EXTRA_BODY,
    fetch: options.fetch,
  });
}
