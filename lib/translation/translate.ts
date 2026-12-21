import { TranslationError } from "./errors";
import { buildPrompt } from "./prompt";
import type { ChatClient, TranslateInput } from "./types";

const FENCE = /^```[^\n]*\n([\s\S]*?)\n?```$/;
const QUOTE_PAIRS: [string, string][] = [
  ['"', '"'],
  ["“", "”"],
  ["「", "」"],
  ["『", "』"],
];

function clean(raw: string): string {
  let text = raw.trim();
  const fence = FENCE.exec(text);
  if (fence) text = fence[1].trim();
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

export async function translate(
  input: TranslateInput,
  deps: { chat: ChatClient; signal?: AbortSignal },
): Promise<string> {
  const raw = await deps.chat.complete(buildPrompt(input), {
    signal: deps.signal,
  });
  const text = clean(raw);
  if (!text) throw new TranslationError("The model returned an empty translation.", "empty_output");
  return text;
}
