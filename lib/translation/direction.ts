/** `zh-en` reads Chinese the owner received; `en-zh` writes Chinese to send (ADR-0014). */
export type Direction = "en-zh" | "zh-en";
export const DIRECTIONS: readonly Direction[] = ["en-zh", "zh-en"];
export const isDirection = (value: unknown): value is Direction => DIRECTIONS.includes(value as Direction);

/**
 * Guesses the direction from the text. Both languages are often mixed, so it
 * goes by which carries the sentence: a Chinese word is about two characters,
 * so more characters than Latin words means mostly Chinese.
 */
export function detectDirection(text: string): Direction {
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const latinWords = text.match(/\p{Script=Latin}[\p{Script=Latin}\p{N}'’-]*/gu)?.length ?? 0;
  return han > latinWords ? "zh-en" : "en-zh";
}
