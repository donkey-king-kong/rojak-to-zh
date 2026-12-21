import { describe, expect, it } from "vitest";
import { translate } from "./translate";
import { TranslationError } from "./errors";
import type { ChatClient, ChatMessage } from "./types";

function fakeChat(reply: string) {
  const calls: { messages: ChatMessage[]; signal?: AbortSignal }[] = [];
  const chat: ChatClient = {
    async complete(messages, options) {
      calls.push({ messages, signal: options?.signal });
      return reply;
    },
  };
  return { chat, calls };
}

const input = { sourceText: "Can or not?", targetVariety: "mainland" } as const;

describe("translate", () => {
  it("sends a system and a user message and returns the reply", async () => {
    const { chat, calls } = fakeChat("可以吗？");
    expect(await translate(input, { chat })).toBe("可以吗？");
    expect(calls).toHaveLength(1);
    expect(calls[0].messages.map((m) => m.role)).toEqual(["system", "user"]);
    expect(calls[0].messages[1].content).toContain("Can or not?");
  });

  it("trims whitespace", async () => {
    const { chat } = fakeChat("  \n可以吗？\n ");
    expect(await translate(input, { chat })).toBe("可以吗？");
  });

  it.each([
    ["“可以吗？”"],
    ['"可以吗？"'],
    ["「可以吗？」"],
    ["```\n可以吗？\n```"],
    ["```text\n可以吗？\n```"],
  ])("strips wrapping quotes or fences: %s", async (reply) => {
    const { chat } = fakeChat(reply);
    expect(await translate(input, { chat })).toBe("可以吗？");
  });

  it("keeps quotes that are not wrapping the whole output", async () => {
    const { chat } = fakeChat("他说“好”，然后走了。");
    expect(await translate(input, { chat })).toBe("他说“好”，然后走了。");
  });

  it("forwards the abort signal", async () => {
    const { chat, calls } = fakeChat("好");
    const controller = new AbortController();
    await translate(input, { chat, signal: controller.signal });
    expect(calls[0].signal).toBe(controller.signal);
  });

  it.each([[""], ["   \n"], ['""'], ["```\n```"]])(
    "throws TranslationError on empty output: %j",
    async (reply) => {
      const { chat } = fakeChat(reply);
      await expect(translate(input, { chat })).rejects.toBeInstanceOf(
        TranslationError,
      );
    },
  );
});
