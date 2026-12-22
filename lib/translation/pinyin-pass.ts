import { buildPinyinPrompt } from "./prompt";
import { validateSegments } from "./segments";
import type { ChatClient, Segment, Usage } from "./types";

/** Longest piece sent in one pinyin request; longer paragraphs split at sentence ends. */
export const PIECE_CHARS = 400;
/** A piece's pinyin is asked for at most twice. */
const PIECE_ATTEMPTS = 2;

const HAN = /\p{Script=Han}/u;

/**
 * Cuts a translation into the pieces that get pinyin separately: each run of
 * line breaks is its own piece, and a paragraph longer than PIECE_CHARS is cut
 * after sentence-ending punctuation. The pieces join back to `text` exactly.
 */
export function splitPieces(text: string): string[] {
  const pieces: string[] = [];
  for (const part of text.split(/(\n+)/)) {
    if (part === "") continue;
    if (part.startsWith("\n") || [...part].length <= PIECE_CHARS) {
      pieces.push(part);
      continue;
    }
    let current = "";
    for (const sentence of part.match(/[^。！？!?；;]*[。！？!?；;]*/gu) ?? [part]) {
      if (sentence === "") continue;
      if (current && [...current].length + [...sentence].length > PIECE_CHARS) {
        pieces.push(current);
        current = "";
      }
      current += sentence;
    }
    if (current) pieces.push(current);
  }
  return pieces;
}

async function piecePinyin(
  piece: string,
  deps: { chat: ChatClient; signal?: AbortSignal; onUsage: (usage: Usage) => void },
): Promise<Segment[]> {
  const bare = [{ text: piece, pinyin: null }];
  if (!HAN.test(piece)) return bare;
  for (let attempt = 0; attempt < PIECE_ATTEMPTS; attempt++) {
    if (deps.signal?.aborted) break;
    try {
      const raw = await deps.chat.complete(buildPinyinPrompt(piece), {
        signal: deps.signal,
        onUsage: deps.onUsage,
      });
      const { segments } = JSON.parse(raw.trim()) as { segments?: unknown };
      const valid = validateSegments(piece, segments);
      if (valid) return valid;
    } catch {
      // Try once more; a piece that still fails is shown without pinyin and
      // never fails the translation.
    }
  }
  return bare;
}

/**
 * Second chance at pinyin when the translation's own word list was unusable,
 * which is the norm for long text (ADR-0008): one request per piece, all at
 * once. Pieces that fail show without pinyin; null if none succeeded.
 */
export async function addPinyin(
  translation: string,
  deps: { chat: ChatClient; signal?: AbortSignal; onUsage: (usage: Usage) => void },
): Promise<Segment[] | null> {
  const parts = await Promise.all(splitPieces(translation).map((piece) => piecePinyin(piece, deps)));
  return validateSegments(translation, parts.flat());
}
