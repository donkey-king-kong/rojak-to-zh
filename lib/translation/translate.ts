import { TranslationError } from "./errors";
import { buildPrompt } from "./prompt";
import { addPinyin } from "./pinyin-pass";
import { validateSegments } from "./segments";
import type { ChatClient, TranslateInput, Translation, Usage } from "./types";

const FENCE = /^```[^\n]*\n([\s\S]*?)\n?```$/;
const QUOTE_PAIRS: [string, string][] = [
  ['"', '"'],
  ["“", "”"],
  ["「", "」"],
  ["『", "』"],
];
/** One retry: JSON mode occasionally returns blank content (ADR-0008). */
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
  options: { withPinyin?: boolean } = {},
): Promise<Translation> {
  // English has no pinyin. Without pinyin (long text): the Chinese only, much faster; the caller gets
  // the pinyin later, paragraph by paragraph (ADR-0008).
  const withPinyin = options.withPinyin !== false && input.direction !== "zh-en";
  const messages = buildPrompt(input, { withPinyin });
  let usage: Usage | undefined;
  const onUsage = (u: Usage) => {
    usage = {
      inputCacheHit: (usage?.inputCacheHit ?? 0) + u.inputCacheHit,
      inputCacheMiss: (usage?.inputCacheMiss ?? 0) + u.inputCacheMiss,
      output: (usage?.output ?? 0) + u.output,
    };
  };
  const withUsage = (t: Translation): Translation => (usage ? { ...t, usage } : t);
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const raw = await deps.chat.complete(messages, { signal: deps.signal, onUsage });
    const reply = parseReply(raw);
    if (!reply) continue;
    const translation = stripQuotes(reply.translation);
    if (!translation) {
      throw new TranslationError("The model returned an empty translation.", "empty_output");
    }
    if (!withPinyin) return withUsage({ translation, segments: null });
    // A missing or broken word list (the norm on long text) gets a second
    // chance paragraph by paragraph, instead of redoing the whole translation.
    const segments =
      validateSegments(translation, reply.segments) ??
      (await addPinyin(translation, { chat: deps.chat, signal: deps.signal, onUsage }));
    return withUsage({ translation, segments });
  }
  throw new TranslationError("The model did not return the expected JSON.", "bad_response");
}
