import { TranslationError } from "./errors";
import type { ChatClient, ChatMessage, Usage } from "./types";

export type OpenAICompatibleConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Sampling temperature. Omitted from the request when undefined. */
  temperature?: number;
  /** Extra top-level request fields a provider needs (e.g. DeepSeek's `thinking`). */
  extraBody?: Record<string, unknown>;
  /** Injectable for tests. Defaults to the global fetch. */
  fetch?: typeof fetch;
};

function extractContent(body: unknown): string | undefined {
  const content = (
    body as { choices?: { message?: { content?: unknown } }[] } | null
  )?.choices?.[0]?.message?.content;
  return typeof content === "string" ? content : undefined;
}

const count = (value: unknown) => (typeof value === "number" && value >= 0 ? value : 0);

/** DeepSeek splits input into cache hits and misses; others report prompt_tokens only. */
function extractUsage(body: unknown): Usage | undefined {
  const usage = (body as { usage?: Record<string, unknown> } | null)?.usage;
  if (!usage || typeof usage !== "object") return undefined;
  const hit = count(usage.prompt_cache_hit_tokens);
  const miss =
    usage.prompt_cache_miss_tokens !== undefined
      ? count(usage.prompt_cache_miss_tokens)
      : Math.max(0, count(usage.prompt_tokens) - hit);
  return { inputCacheHit: hit, inputCacheMiss: miss, output: count(usage.completion_tokens) };
}

export function createOpenAICompatibleClient(
  config: OpenAICompatibleConfig,
): ChatClient {
  const url = `${config.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const doFetch = config.fetch ?? fetch;

  return {
    async complete(messages: ChatMessage[], options) {
      let response: Response;
      try {
        response = await doFetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: config.model,
            messages,
            stream: false,
            ...(config.temperature !== undefined && {
              temperature: config.temperature,
            }),
            ...config.extraBody,
          }),
          signal: options?.signal,
        });
      } catch {
        // Deliberately drop the original error: it could echo request details.
        throw new TranslationError(
          options?.signal?.aborted
            ? "The translation request was aborted or timed out."
            : "Could not reach the translation provider.",
          options?.signal?.aborted ? "timeout" : "provider_unreachable",
        );
      }

      if (!response.ok) {
        throw new TranslationError(
          `The translation provider returned status ${response.status}.`,
          `provider_status_${response.status}`,
        );
      }

      let body: unknown;
      try {
        body = await response.json();
      } catch {
        throw new TranslationError("The translation provider returned an unreadable response.", "bad_response");
      }
      // Billed even when the content turns out unusable, so report it first.
      const usage = extractUsage(body);
      if (usage) options?.onUsage?.(usage);
      const content = extractContent(body);
      if (content === undefined) {
        throw new TranslationError("The translation provider returned an unexpected response.", "bad_response");
      }
      return content;
    },
  };
}
