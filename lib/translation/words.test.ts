import { describe, expect, it } from "vitest";
import { MAX_WORD_CHARS, MAX_WORDS, parseWords, usesWord } from "./words";

describe("usesWord", () => {
  it.each([
    ["Got Meeting at 3", "meeting", true],
    ["two meetings today", "meeting", true],
    ["read the book", "ok", false],
    ["please follow\nup now", "follow up", true],
    ["C++ is hard", "c++", true],
    ["see you", "meeting", false],
  ])("%j uses %j: %s", (text, word, expected) => {
    expect(usesWord(text, word)).toBe(expected);
  });
});

describe("parseWords", () => {
  it("cleans words, and treats absent as empty", () => {
    expect(parseWords([" follow \n up "])).toEqual(["follow up"]);
    expect(parseWords(undefined)).toEqual([]);
  });

  it.each([
    ["not a list", "app"],
    ["not text", [1]],
    ["blank", [" "]],
    ["too long", ["x".repeat(MAX_WORD_CHARS + 1)]],
    ["too many", Array(MAX_WORDS + 1).fill("a")],
  ])("rejects %s", (_name, value) => {
    expect(parseWords(value)).toBeNull();
  });
});
