import { cleanWord, MAX_WORDS, parseWords } from "../translation/words";

// ADR-0011: the word lists are kept in this browser and sent with each request.
const WORDS_KEY = "rojak.words";

export type WordRule = "keep" | "translate";
export type WordLists = Record<WordRule, string[]>;

export function loadWords(): WordLists {
  try {
    const value = JSON.parse(window.localStorage.getItem(WORDS_KEY) ?? "{}") as Record<string, unknown> | null;
    return { keep: parseWords(value?.keep) ?? [], translate: parseWords(value?.translate) ?? [] };
  } catch {
    return { keep: [], translate: [] };
  }
}

export function saveWords(lists: WordLists) {
  try {
    if (lists.keep.length + lists.translate.length === 0) window.localStorage.removeItem(WORDS_KEY);
    else window.localStorage.setItem(WORDS_KEY, JSON.stringify(lists));
  } catch {
    // Storage can be blocked; the lists still work for this visit.
  }
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function removeWord(lists: WordLists, word: string): WordLists {
  const without = (list: string[]) => list.filter((w) => !same(w, word));
  return { keep: without(lists.keep), translate: without(lists.translate) };
}

/** Adds a word under one rule, moving it if the other had it. Null when that list is full. */
export function addWord(lists: WordLists, rule: WordRule, raw: string): WordLists | null {
  const word = cleanWord(raw);
  const rest = removeWord(lists, word);
  if (rest[rule].length >= MAX_WORDS) return null;
  return { ...rest, [rule]: [...rest[rule], word] };
}
