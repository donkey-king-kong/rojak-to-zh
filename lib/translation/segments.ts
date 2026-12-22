import type { Segment } from "./types";

const HAN = /\p{Script=Han}/gu;
/** A pinyin syllable after NFD: letters plus tone marks and the ü dots. */
const SYLLABLE = /^[a-z\u0300\u0301\u0304\u0308\u030c]+$/i;
const MARKS = /[\u0300-\u036f]/g;

/** Syllables must match the Chinese characters; 儿 may merge into the one before. */
function syllablesMatch(han: string[], pinyin: string): boolean {
  const syllables = pinyin.normalize("NFD").trim().split(/\s+/);
  if (!syllables.every((s) => SYLLABLE.test(s))) return false;
  const merged = han.length - syllables.length;
  if (merged === 0) return true;
  const mergeable = han.filter((c, i) => i > 0 && c === "儿").length;
  const erhua = syllables.filter((s) => {
    const plain = s.replace(MARKS, "").toLowerCase();
    return plain.endsWith("r") && plain !== "er";
  }).length;
  return merged > 0 && merged <= Math.min(mergeable, erhua);
}

/**
 * The segment, or null when it is not one at all. A word whose pinyin is
 * malformed keeps its text and loses only its pinyin, so one bad word does not
 * cost the whole translation its pinyin.
 */
function parseSegment(value: unknown): Segment | null {
  if (typeof value !== "object" || value === null) return null;
  const { text, pinyin } = value as Record<string, unknown>;
  if (typeof text !== "string" || text === "") return null;
  const han = text.match(HAN);
  const valid = han !== null && typeof pinyin === "string" && syllablesMatch(han, pinyin);
  return { text, pinyin: valid ? (pinyin as string) : null };
}

/**
 * Cuts `translation` at the same places as `segments`, so the texts join to it
 * exactly. Only spaces may differ (the model often adds or drops one beside an
 * English word); any other difference returns null.
 */
function recut(translation: string, segments: Segment[]): Segment[] | null {
  const result: Segment[] = [];
  let at = 0;
  function spaces() {
    const from = at;
    while (translation[at] === " ") at++;
    return translation.slice(from, at);
  }
  for (const { text, pinyin } of segments) {
    const word = text.replaceAll(" ", "");
    if (word === "") continue;
    const before = spaces();
    let taken = "";
    for (let i = 0; i < word.length; i++) {
      if (i > 0) taken += spaces();
      if (translation[at] !== word[i]) return null;
      taken += translation[at++];
    }
    // A space never goes under pinyin.
    if (before && pinyin !== null) result.push({ text: before, pinyin: null });
    result.push({ text: pinyin === null ? before + taken : taken, pinyin });
  }
  const rest = spaces();
  if (rest) result.push({ text: rest, pinyin: null });
  return at === translation.length ? result : null;
}

/**
 * The model's segments, or null unless they are all segments and together they
 * spell `translation`, spaces aside (ADR-0008). Misaligned pinyin must never
 * reach the screen. A word with malformed pinyin is shown without it; if no
 * word is left with pinyin, the result is null. Readings and tones are not (and
 * cannot be) checked.
 */
export function validateSegments(translation: string, value: unknown): Segment[] | null {
  if (!Array.isArray(value)) return null;
  const segments: Segment[] = [];
  for (const item of value) {
    const segment = parseSegment(item);
    if (!segment) return null;
    segments.push(segment);
  }
  const result = recut(translation, segments);
  return result?.some((s) => s.pinyin !== null) ? result : null;
}
