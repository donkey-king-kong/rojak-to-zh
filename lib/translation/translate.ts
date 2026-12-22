import { TranslationError } from "./errors";
import { buildPrompt } from "./prompt";
import { validateSegments } from "./segments";
import type { ChatClient, TranslateInput, Translation, Usage } from "./types";

const FENCE = /^```[^\n]*\n([\s\S]*?)\n?```$/;
const QUOTE_PAIRS: [string, string][] = [
  ['"', '"'],
  ["“", "”"],
  ["「", "」"],
  ["『", "』"],
];
/**
 * One retry: JSON mode occasionally returns blank content, and on long text the
 * model sometimes leaves the segments out (ADR-0008).
 */
const ATTEMPTS = 2;

function stripQuotes(raw: string): string {
  let text = raw.trim();
  for (const [open, close] of QUOTE_PAIRS) {
    if (
      text.length >= 2 &&
      text.startsWith(open) &&
      text.endsWith(close) &&
      !text.slice(1, -1).includes(open) &&
      !text.slice(1, -1).includes(close)
    ) {
      text = text.slice(1, -1).trim();
      break;
    }
  }
  return text;
}

/** The reply's JSON object, or null when it is blank, cut off or not the expected shape. */
function parseReply(raw: string): { translation: string; segments?: unknown } | null {
  const text = raw.trim();
  let value: unknown;
  try {
    value = JSON.parse(FENCE.exec(text)?.[1] ?? text);
  } catch {
    return null;
  }
  const reply = value as { translation?: unknown; segments?: unknown } | null;
  return typeof reply?.translation === "string"
    ? { translation: reply.translation, segments: reply.segments }
    : null;
}

export async function translate(
  input: TranslateInput,
  deps: { chat: ChatClient; signal?: AbortSignal },
): Promise<Translation> {
  const messages = buildPrompt(input);
  let usage: Usage | undefined;
  const onUsage = (u: Usage) => {
    usage = {
      inputCacheHit: (usage?.inputCacheHit ?? 0) + u.inputCacheHit,
      inputCacheMiss: (usage?.inputCacheMiss ?? 0) + u.inputCacheMiss,
      output: (usage?.output ?? 0) + u.output,
    };
  };
  const withUsage = (t: Translation): Translation => (usage ? { ...t, usage } : t);
  // A translation that came without segments, kept in case the retry goes worse.
  let fallback: Translation | undefined;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    let raw: string;
    try {
      raw = await deps.chat.complete(messages, { signal: deps.signal, onUsage });
    } catch (error) {
      if (fallback) return withUsage(fallback);
      throw error;
    }
    const reply = parseReply(raw);
    if (!reply) continue;
    const translation = stripQuotes(reply.translation);
    if (!translation) {
      if (fallback) return withUsage(fallback);
      throw new TranslationError("The model returned an empty translation.", "empty_output");
    }
    if (!Array.isArray(reply.segments)) {
      fallback = { translation, segments: null };
      continue;
    }
    return withUsage({ translation, segments: validateSegments(translation, reply.segments) });
  }
  if (fallback) return withUsage(fallback);
  throw new TranslationError("The model did not return the expected JSON.", "bad_response");
}
