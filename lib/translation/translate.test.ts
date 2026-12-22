import { describe, expect, it } from "vitest";
import { translate } from "./translate";
import { buildPrompt } from "./prompt";
import { TranslationError } from "./errors";
import type { ChatClient, ChatMessage, Segment } from "./types";

/** Replies in order; the last reply repeats. */
function fakeChat(...replies: string[]) {
  const calls: { messages: ChatMessage[]; signal?: AbortSignal }[] = [];
  const chat: ChatClient = {
    async complete(messages, options) {
      calls.push({ messages, signal: options?.signal });
      return replies[Math.min(calls.length, replies.length) - 1];
    },
  };
  return { chat, calls };
}

const seg = (text: string, pinyin: string | null = null): Segment => ({ text, pinyin });
const reply = (translation: unknown, segments?: unknown) =>
  JSON.stringify({ translation, segments });

const input = { sourceText: "Can or not?", targetVariety: "mainland" } as const;

async function segmentsFor(translation: string, segments: unknown) {
  const { chat } = fakeChat(reply(translation, segments));
  const result = await translate(input, { chat });
  expect(result.translation).toBe(translation);
  return result.segments;
}

describe("translate", () => {
  it("returns the translation and its pinyin segments", async () => {
    const segments = [seg("我们", "wǒ men"), seg(" app"), seg("，"), seg("可以", "kě yǐ"), seg("吗", "ma"), seg("？")];
    const { chat, calls } = fakeChat(reply("我们 app，可以吗？", segments));
    expect(await translate(input, { chat })).toEqual({ translation: "我们 app，可以吗？", segments });
    expect(calls).toHaveLength(1);
    expect(calls[0].messages.map((m) => m.role)).toEqual(["system", "user"]);
    expect(calls[0].messages[1].content).toContain("Can or not?");
  });

  it("accepts its own prompt's example reply", async () => {
    const [system] = buildPrompt(input);
    const example = /^Example:\n(.*)$/m.exec(system.content)?.[1] ?? "";
    const { chat } = fakeChat(example);
    expect((await translate(input, { chat })).segments).not.toBeNull();
  });

  it("trims whitespace around the translation", async () => {
    const { chat } = fakeChat(reply("  可以吗？\n", []));
    expect((await translate(input, { chat })).translation).toBe("可以吗？");
  });

  it.each([["“可以吗？”"], ['"可以吗？"'], ["「可以吗？」"]])(
    "strips quotes wrapping the translation: %s",
    async (wrapped) => {
      const { chat } = fakeChat(reply(wrapped, []));
      expect((await translate(input, { chat })).translation).toBe("可以吗？");
    },
  );

  it("accepts JSON wrapped in a code fence", async () => {
    const { chat } = fakeChat(["```json", reply("好", [seg("好", "hǎo")]), "```"].join("\n"));
    expect((await translate(input, { chat })).translation).toBe("好");
  });

  it("keeps quotes that are not wrapping the whole output", async () => {
    const { chat } = fakeChat(reply("他说“好”，然后走了。", []));
    expect((await translate(input, { chat })).translation).toBe("他说“好”，然后走了。");
  });

  it("forwards the abort signal", async () => {
    const { chat, calls } = fakeChat(reply("好", []));
    const controller = new AbortController();
    await translate(input, { chat, signal: controller.signal });
    expect(calls[0].signal).toBe(controller.signal);
  });

  it.each([[""], ["   \n"], ['""']])("throws empty_output on an empty translation: %j", async (text) => {
    const { chat } = fakeChat(reply(text, []));
    await expect(translate(input, { chat })).rejects.toMatchObject({ reason: "empty_output" });
  });
});

describe("translate: unusable reply", () => {
  it.each([
    ["blank", "      "],
    ["not JSON", "可以吗？"],
    ["cut off", '{"translation": "可以'],
    ["not an object", '["好"]'],
    ["no translation", '{"segments": []}'],
    ["non-string translation", '{"translation": 5}'],
  ])("retries once on a %s reply", async (_name, bad) => {
    const { chat, calls } = fakeChat(bad, reply("好", [seg("好", "hǎo")]));
    expect((await translate(input, { chat })).translation).toBe("好");
    expect(calls).toHaveLength(2);
  });

  it("fails with bad_response after the second unusable reply", async () => {
    const { chat, calls } = fakeChat("   ");
    const error = await translate(input, { chat }).catch((e) => e);
    expect(error).toBeInstanceOf(TranslationError);
    expect(error.reason).toBe("bad_response");
    expect(calls).toHaveLength(2);
  });
});

describe("translate: pinyin validation", () => {
  it.each([
    ["erhua merged", "一会儿", [seg("一会儿", "yí huìr")]],
    ["erhua separate", "一会儿", [seg("一会儿", "yí huì er")]],
    ["儿 as its own syllable", "女儿", [seg("女儿", "nǚ ér")]],
    ["mixed segment", "T恤。", [seg("T恤", "xù"), seg("。")]],
    ["punctuation attached", "好。", [seg("好。", "hǎo")]],
    ["new lines", "好\n\n好", [seg("好", "hǎo"), seg("\n\n"), seg("好", "hǎo")]],
  ])("accepts %s", async (_name, translation, segments) => {
    expect(await segmentsFor(translation, segments)).toEqual(segments);
  });

  it.each([
    ["not a list", "好", "hǎo"],
    ["missing", "好", undefined],
    ["a non-object segment", "好", ["好"]],
    ["a non-string text", "好", [{ text: 1, pinyin: null }]],
    ["an empty text", "好", [seg(""), seg("好", "hǎo")]],
    ["words that don't join to the translation", "好的", [seg("好", "hǎo")]],
    ["reordered words", "你好", [seg("好", "hǎo"), seg("你", "nǐ")]],
    ["no word left with pinyin", "好。", [seg("好", "hao3"), seg("。")]],
  ])("drops all pinyin but keeps the translation: %s", async (_name, translation, segments) => {
    expect(await segmentsFor(translation, segments)).toBeNull();
  });

  // One bad word loses only its own pinyin (ADR-0008).
  it.each([
    ["too few syllables", "我们", "wǒ"],
    ["too many syllables", "好", "hǎo de"],
    ["joined syllables", "我们", "wǒmen"],
    ["no pinyin on Chinese", "好", null],
    ["a non-string pinyin", "好", 3],
    ["pinyin on English", "app", "app"],
    ["pinyin on punctuation", "，", "，"],
    ["tone numbers", "好", "hao3"],
    ["Chinese as pinyin", "好", "好"],
    ["a merge without an r", "一会儿", "yí huì"],
    ["a merge without 儿", "好的", "hǎor"],
  ])("drops only that word's pinyin: %s", async (_name, text, pinyin) => {
    const segments = [{ text, pinyin }, seg("来", "lái")];
    expect(await segmentsFor(`${text}来`, segments)).toEqual([seg(text), seg("来", "lái")]);
  });
});

describe("translate: spacing differences", () => {
  // The translation is the authority on spaces; words are re-cut from it.
  it.each([
    [
      "the words add a space",
      "好。Jun 来",
      [seg("好", "hǎo"), seg("。"), seg(" Jun"), seg(" "), seg("来", "lái")],
      [seg("好", "hǎo"), seg("。"), seg("Jun"), seg(" "), seg("来", "lái")],
    ],
    [
      "the words drop a space before English",
      "就 ok",
      [seg("就", "jiù"), seg("ok")],
      [seg("就", "jiù"), seg(" ok")],
    ],
    [
      "the words drop a space before Chinese",
      "app 好",
      [seg("app"), seg("好", "hǎo")],
      [seg("app"), seg(" "), seg("好", "hǎo")],
    ],
    [
      "a space-only word has no space to stand for",
      "好ok",
      [seg("好", "hǎo"), seg(" "), seg("ok")],
      [seg("好", "hǎo"), seg("ok")],
    ],
  ])("keeps the pinyin when %s", async (_name, translation, given, expected) => {
    expect(await segmentsFor(translation, given)).toEqual(expected);
  });

  it("does not forgive a missing line break", async () => {
    expect(await segmentsFor("好\n好", [seg("好", "hǎo"), seg("好", "hǎo")])).toBeNull();
  });
});

describe("translate: pinyin pass", () => {
  const isPinyinRequest = (messages: ChatMessage[]) => messages[0].content.startsWith("You add Hanyu Pinyin");
  const pieceOf = (messages: ChatMessage[]) => /<chinese_text>\n([\s\S]*)\n<\/chinese_text>/.exec(messages[1].content)![1];

  /** Translation replies come from `translationReply`; pinyin requests from `pinyinFor`. */
  function routedChat(translationReply: string, pinyinFor: (piece: string) => string | Error) {
    const calls = { translation: 0, pinyin: [] as string[] };
    const chat: ChatClient = {
      async complete(messages) {
        if (!isPinyinRequest(messages)) {
          calls.translation++;
          return translationReply;
        }
        const piece = pieceOf(messages);
        calls.pinyin.push(piece);
        const out = pinyinFor(piece);
        if (out instanceof Error) throw out;
        return out;
      },
    };
    return { chat, calls };
  }
  const pinyinReply = (segments: Segment[]) => JSON.stringify({ segments });

  it("is not used when the word list is valid", async () => {
    const { chat, calls } = routedChat(reply("好", [seg("好", "hǎo")]), () => new Error("unused"));
    expect((await translate(input, { chat })).segments).toEqual([seg("好", "hǎo")]);
    expect(calls.pinyin).toEqual([]);
  });

  it("gets pinyin per paragraph when the word list is left out, without redoing the translation", async () => {
    const readings: Record<string, Segment[]> = {
      "你好。": [seg("你好", "nǐ hǎo"), seg("。")],
      "再见。": [seg("再见", "zài jiàn"), seg("。")],
    };
    const { chat, calls } = routedChat(reply("你好。\n\n再见。"), (piece) => pinyinReply(readings[piece]));
    const result = await translate(input, { chat });
    expect(result.translation).toBe("你好。\n\n再见。");
    expect(result.segments).toEqual([seg("你好", "nǐ hǎo"), seg("。"), seg("\n\n"), seg("再见", "zài jiàn"), seg("。")]);
    expect(calls.translation).toBe(1);
    expect(calls.pinyin.sort()).toEqual(["你好。", "再见。"]);
  });

  it("is used when the word list is present but doesn't match", async () => {
    const { chat, calls } = routedChat(reply("好", [seg("坏", "huài")]), () => pinyinReply([seg("好", "hǎo")]));
    expect((await translate(input, { chat })).segments).toEqual([seg("好", "hǎo")]);
    expect(calls.pinyin).toEqual(["好"]);
  });

  it("shows a failed paragraph without pinyin and keeps the rest", async () => {
    const { chat } = routedChat(reply("你好。\n再见。"), (piece) =>
      piece === "你好。" ? pinyinReply([seg("你好", "nǐ hǎo"), seg("。")]) : new Error("down"),
    );
    expect((await translate(input, { chat })).segments).toEqual([seg("你好", "nǐ hǎo"), seg("。"), seg("\n"), seg("再见。")]);
  });

  it("asks once more for a paragraph whose pinyin failed", async () => {
    let tries = 0;
    const { chat, calls } = routedChat(reply("好"), () => (tries++ === 0 ? "not json" : pinyinReply([seg("好", "hǎo")])));
    expect((await translate(input, { chat })).segments).toEqual([seg("好", "hǎo")]);
    expect(calls.pinyin).toEqual(["好", "好"]);
  });

  it("returns the translation without pinyin when every paragraph fails", async () => {
    const { chat } = routedChat(reply("好"), () => "not json");
    expect(await translate(input, { chat })).toEqual({ translation: "好", segments: null });
  });

  it("skips paragraphs with no Chinese", async () => {
    const { chat, calls } = routedChat(reply("OK\n好"), () => pinyinReply([seg("好", "hǎo")]));
    expect((await translate(input, { chat })).segments).toEqual([seg("OK"), seg("\n"), seg("好", "hǎo")]);
    expect(calls.pinyin).toEqual(["好"]);
  });

  it("counts the pinyin requests' usage too", async () => {
    const chat: ChatClient = {
      async complete(messages, options) {
        options?.onUsage?.({ inputCacheHit: 0, inputCacheMiss: 10, output: 5 });
        return isPinyinRequest(messages) ? pinyinReply([seg("好", "hǎo")]) : reply("好");
      },
    };
    expect((await translate(input, { chat })).usage).toEqual({ inputCacheHit: 0, inputCacheMiss: 20, output: 10 });
  });

  it("still fails when the translation call itself fails", async () => {
    const chat: ChatClient = {
      async complete() {
        throw new TranslationError("down", "provider_unreachable");
      },
    };
    await expect(translate(input, { chat })).rejects.toMatchObject({ reason: "provider_unreachable" });
  });
});

describe("translate: usage", () => {
  it("adds up the usage of every call, retries included", async () => {
    const replies = ["   ", reply("好", [seg("好", "hǎo")])];
    let n = 0;
    const chat: ChatClient = {
      async complete(_messages, options) {
        options?.onUsage?.({ inputCacheHit: 10, inputCacheMiss: 5, output: 3 });
        return replies[n++];
      },
    };
    expect((await translate(input, { chat })).usage).toEqual({ inputCacheHit: 20, inputCacheMiss: 10, output: 6 });
  });

  it("leaves usage out when the provider reports none", async () => {
    const { chat } = fakeChat(reply("好", [seg("好", "hǎo")]));
    expect(await translate(input, { chat })).not.toHaveProperty("usage");
  });
});

describe("translate: without pinyin (long text)", () => {
  it("asks for the Chinese only and makes no pinyin requests", async () => {
    const prompts: ChatMessage[][] = [];
    const chat: ChatClient = {
      async complete(messages) {
        prompts.push(messages);
        return JSON.stringify({ translation: "好" });
      },
    };
    expect(await translate(input, { chat }, { withPinyin: false })).toEqual({ translation: "好", segments: null });
    expect(prompts).toHaveLength(1);
    expect(prompts[0][0].content).not.toContain('"segments"');
  });
});
