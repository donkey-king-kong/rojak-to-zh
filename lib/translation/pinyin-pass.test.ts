import { describe, expect, it } from "vitest";
import { PIECE_CHARS, splitPieces } from "./pinyin-pass";

describe("splitPieces", () => {
  it("keeps each paragraph and each run of line breaks as its own piece", () => {
    expect(splitPieces("第一段。\n\n第二段。\n第三段。")).toEqual(["第一段。", "\n\n", "第二段。", "\n", "第三段。"]);
  });

  it("cuts a long paragraph after sentence ends, each piece within the limit", () => {
    const sentence = "这是一个很长的句子，用来测试分段。"; // 17 characters
    const paragraph = sentence.repeat(60);
    const pieces = splitPieces(paragraph);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.join("")).toBe(paragraph);
    for (const piece of pieces) {
      expect([...piece].length).toBeLessThanOrEqual(PIECE_CHARS);
      expect(piece.endsWith("。")).toBe(true);
    }
  });

  it("always joins back to the text", () => {
    const text = "  开头有空格。\n\nOK 就这样！\n\n\n结尾没有标点";
    expect(splitPieces(text).join("")).toBe(text);
  });
});
