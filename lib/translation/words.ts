/** The owner's word lists (ADR-0011). Limits are per list. */
export const MAX_WORDS = 50;
export const MAX_WORD_CHARS = 40;

/** Trimmed, with inner whitespace as single spaces, so a word stays on one line. */
export const cleanWord = (word: string) => word.trim().replace(/\s+/g, " ");

/** Whether `text` uses `word`, in any case and with any ending (meeting, meetings). */
export function usesWord(text: string, word: string): boolean {
  const pattern = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${pattern}`, "iu").test(text);
}

/** A clean list, or null when `value` isn't a list of usable words. Absent means empty. */
export function parseWords(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_WORDS) return null;
  const words: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") return null;
    const word = cleanWord(item);
    if (word === "" || [...word].length > MAX_WORD_CHARS) return null;
    words.push(word);
  }
  return words;
}
