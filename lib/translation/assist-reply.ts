import { validateSegments } from "./segments";

// Used on both sides: on the model's reply, and by the page on the server's.

/** `pinyin` is null when the model's reading doesn't fit the characters. */
export type WordNote = { text: string; pinyin: string | null; meaning: string; usage: string };
export type FoundWord = WordNote & { example: { chinese: string; english: string } | null };

export type Explanation = {
  meaning: string;
  usage: string;
  /** Other things it could mean; often empty. */
  alternatives: string[];
  words: WordNote[];
};

const MAX_WORDS = 6;
const MAX_ALTERNATIVES = 4;
const HAN = /\p{Script=Han}/u;

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const record = (value: unknown) => (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;

/**
 * Whether a reading fits its word. Shown beside the word, not over each
 * character, so syllables run together (kǒngpà) are fine if their number fits.
 */
function fits(word: string, pinyin: string): boolean {
  if (validateSegments(word, [{ text: word, pinyin }])) return true;
  const plain = pinyin.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return /^[a-z ]+$/.test(plain) && plain.match(/[aeiou]+/g)?.length === word.match(/\p{Script=Han}/gu)?.length;
}

function parseWord(value: unknown): WordNote | null {
  const v = record(value);
  const word = text(v.text);
  const meaning = text(v.meaning);
  if (!HAN.test(word) || !meaning) return null;
  const pinyin = text(v.pinyin).replace(/[\p{P}\p{S}\s]+/gu, " ").trim();
  return {
    text: word,
    pinyin: fits(word, pinyin) ? pinyin : null,
    meaning,
    usage: text(v.usage),
  };
}

/** Null when it isn't an explanation. */
export function parseExplanation(value: unknown): Explanation | null {
  const v = record(value);
  const meaning = text(v.meaning);
  if (!meaning) return null;
  return {
    meaning,
    usage: text(v.usage),
    alternatives: list(v.alternatives).map(text).filter(Boolean).slice(0, MAX_ALTERNATIVES),
    words: list(v.words)
      .map(parseWord)
      .filter((w): w is WordNote => w !== null)
      .slice(0, MAX_WORDS),
  };
}

/** Null when it isn't a word list; an empty list means nothing fits. */
export function parseFoundWords(value: unknown): FoundWord[] | null {
  const { words } = record(value);
  if (!Array.isArray(words)) return null;
  const found = words.flatMap((item): FoundWord[] => {
    const word = parseWord(item);
    if (!word) return [];
    const example = record(record(item).example);
    const chinese = text(example.chinese);
    const english = text(example.english);
    return [{ ...word, example: chinese && english ? { chinese, english } : null }];
  });
  // Entries came back but none was usable: a bad reply, not "nothing fits".
  return words.length > 0 && found.length === 0 ? null : found.slice(0, MAX_WORDS);
}
