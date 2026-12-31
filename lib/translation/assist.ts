import { buildExplainPrompt, buildFindWordsPrompt, type ExplainInput, type FindWordsInput } from "./assist-prompt";
import { parseExplanation, parseFoundWords, type Explanation, type FoundWord } from "./assist-reply";
import { TranslationError } from "./errors";
import type { ChatClient, ChatMessage, Usage } from "./types";

export type AssistDeps = { chat: ChatClient; signal?: AbortSignal; onUsage?: (usage: Usage) => void };

/** One retry, like translate: JSON mode occasionally returns blank content (ADR-0008). */
const ATTEMPTS = 2;

async function ask<T>(messages: ChatMessage[], parse: (value: unknown) => T | null, deps: AssistDeps): Promise<T> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const raw = await deps.chat.complete(messages, { signal: deps.signal, onUsage: deps.onUsage });
    try {
      const parsed = parse(JSON.parse(raw));
      if (parsed !== null) return parsed;
    } catch {
      // Blank or cut off: ask once more.
    }
  }
  throw new TranslationError("The model did not return the expected JSON.", "bad_response");
}

/** What the Chinese means and when it is used (ADR-0016). */
export async function explain(input: ExplainInput, deps: AssistDeps): Promise<Explanation> {
  const explanation = await ask(buildExplainPrompt(input), parseExplanation, deps);
  // Only words that are really in the text; anything else would mislead.
  return { ...explanation, words: explanation.words.filter((w) => input.chinese.includes(w.text)) };
}

/** Chinese words for an idea described in English, best first (ADR-0016). */
export function findWords(input: FindWordsInput, deps: AssistDeps): Promise<FoundWord[]> {
  return ask(buildFindWordsPrompt(input), parseFoundWords, deps);
}
