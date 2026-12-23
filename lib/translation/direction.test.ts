import { describe, expect, it } from "vitest";
import { detectDirection } from "./direction";

describe("detectDirection", () => {
  it.each([
    ["能打包吗？", "zh-en"],
    ["OK 收到", "zh-en"],
    ["我的 boss 说要 cancel 那个 meeting", "zh-en"],
    ["請問幾點開門？", "zh-en"],
    ["Can tapau or not?", "en-zh"],
    ["Help me wish him 新年快乐 on Friday can?", "en-zh"],
    ["", "en-zh"],
    ["123 👍", "en-zh"],
  ])("%j is %s", (text, expected) => {
    expect(detectDirection(text)).toBe(expected);
  });
});
