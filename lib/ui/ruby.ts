import type { Segment } from "../translation/types";

/** A run of text with the pinyin shown above it, or none. */
export type RubyUnit = { text: string; rt: string | null };

const HAN = /\p{Script=Han}/u;
const isErhua = (syllable: string) => {
  const plain = syllable.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return plain.endsWith("r") && plain !== "er";
};

/**
 * Splits validated segments (lib/translation/segments.ts) so each syllable sits
 * over its own character, like a textbook, instead of centred over the word.
 * A merged 儿 joins the character before it (会儿 huìr). Text without pinyin is
 * merged into bare runs. The units always join to the translation.
 */
export function rubyUnits(segments: Segment[]): RubyUnit[] {
  const units: RubyUnit[] = [];
  const bare = (text: string) => {
    const last = units.at(-1);
    if (last && last.rt === null) last.text += text;
    else units.push({ text, rt: null });
  };

  for (const { text, pinyin } of segments) {
    if (pinyin === null) {
      bare(text);
      continue;
    }
    const chars = [...text];
    const syllables = pinyin.trim().split(/\s+/);
    let merges = chars.filter((c) => HAN.test(c)).length - syllables.length;
    let next = 0;
    for (const char of chars) {
      if (!HAN.test(char)) {
        bare(char);
        continue;
      }
      const prev = units.at(-1);
      if (char === "儿" && merges > 0 && prev?.rt && isErhua(prev.rt)) {
        prev.text += char;
        merges--;
        continue;
      }
      units.push({ text: char, rt: syllables[next++] ?? null });
    }
  }
  return units;
}
