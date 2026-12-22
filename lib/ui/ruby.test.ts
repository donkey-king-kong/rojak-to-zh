import { describe, expect, it } from "vitest";
import { rubyUnits } from "./ruby";

const seg = (text: string, pinyin: string | null = null) => ({ text, pinyin });

describe("rubyUnits", () => {
  it("puts each syllable over its own character", () => {
    expect(rubyUnits([seg("数据架构", "shù jù jià gòu")])).toEqual([
      { text: "数", rt: "shù" },
      { text: "据", rt: "jù" },
      { text: "架", rt: "jià" },
      { text: "构", rt: "gòu" },
    ]);
  });

  it("leaves text without pinyin bare, merging neighbours", () => {
    expect(rubyUnits([seg("好", "hǎo"), seg(" app"), seg("，")])).toEqual([
      { text: "好", rt: "hǎo" },
      { text: " app，", rt: null },
    ]);
  });

  it("gives no reading to the non-Chinese part of a mixed word", () => {
    expect(rubyUnits([seg("T恤", "xù")])).toEqual([
      { text: "T", rt: null },
      { text: "恤", rt: "xù" },
    ]);
  });

  it("joins a merged 儿 to the character before it", () => {
    expect(rubyUnits([seg("一会儿", "yí huìr")])).toEqual([
      { text: "一", rt: "yí" },
      { text: "会儿", rt: "huìr" },
    ]);
  });

  it("keeps a separately read 儿 on its own", () => {
    expect(rubyUnits([seg("女儿", "nǚ ér")])).toEqual([
      { text: "女", rt: "nǚ" },
      { text: "儿", rt: "ér" },
    ]);
  });

  it("shows a Chinese word that lost its pinyin without a reading", () => {
    expect(rubyUnits([seg(" 的"), seg("数据", "shù jù")])).toEqual([
      { text: " 的", rt: null },
      { text: "数", rt: "shù" },
      { text: "据", rt: "jù" },
    ]);
  });

  it("always spells the translation", () => {
    const segments = [seg("我们", "wǒ men"), seg(" app "), seg("一会儿", "yí huìr"), seg("见", "jiàn"), seg("。")];
    expect(rubyUnits(segments).map((u) => u.text).join("")).toBe("我们 app 一会儿见。");
  });
});
