import { describe, expect, it } from "vitest";
import { MissingConfigError } from "../translation/config";
import { createPinyinHandler, MAX_PINYIN_CHARS, type PinyinHandlerDeps } from "./pinyin-handler";
import { createRateLimiter } from "./rate-limiter";
import type { LogEntry } from "./translate-handler";

const PASSWORD = "correct-horse";
const pinyin = [{ text: "你好", pinyin: "nǐ hǎo" }];

function setup(overrides: Partial<PinyinHandlerDeps> = {}) {
  const logs: LogEntry[] = [];
  const texts: string[] = [];
  const handler = createPinyinHandler({
    addPinyin: async (text, { onUsage }) => {
      texts.push(text);
      onUsage({ inputCacheHit: 0, inputCacheMiss: 100, output: 50 });
      return pinyin;
    },
    checkPassword: (given) => given === PASSWORD,
    price: () => 0.002,
    rateLimiter: createRateLimiter({ perMinute: 10, perDay: 200 }),
    now: () => 0,
    log: (entry) => logs.push(entry),
    timeoutMs: 1000,
    ...overrides,
  });
  return { handler, logs, texts };
}

const req = (body: unknown, password = PASSWORD) =>
  new Request("http://localhost/api/pinyin", {
    method: "POST",
    headers: { "x-app-password": password, "x-forwarded-for": "1.1.1.1" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("pinyin handler", () => {
  it("returns the pinyin and its cost", async () => {
    const { handler, texts, logs } = setup();
    const res = await handler(req({ text: "你好" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ pinyin, costUsd: 0.002 });
    expect(texts).toEqual(["你好"]);
    expect(JSON.stringify(logs)).not.toContain("你好");
  });

  it("rejects a wrong password before reading the text", async () => {
    const { handler, texts } = setup();
    const res = await handler(req({ text: "你好" }, "nope"));
    expect(res.status).toBe(401);
    expect(texts).toEqual([]);
  });

  it.each([
    ["no text", {}],
    ["empty text", { text: "  " }],
    ["not JSON", "{"],
  ])("rejects %s", async (_name, body) => {
    expect((await setup().handler(req(body))).status).toBe(400);
  });

  it("rejects text over the limit", async () => {
    expect((await setup().handler(req({ text: "好".repeat(MAX_PINYIN_CHARS + 1) }))).status).toBe(413);
  });

  it("rate limits", async () => {
    const { handler } = setup({ rateLimiter: createRateLimiter({ perMinute: 1, perDay: 10 }) });
    await handler(req({ text: "你好" }));
    expect((await handler(req({ text: "你好" }))).status).toBe(429);
  });

  it("gives null pinyin, not an error, when the pinyin fails", async () => {
    const { handler } = setup({
      addPinyin: async () => {
        throw new Error("down");
      },
    });
    const res = await handler(req({ text: "你好" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ pinyin: null, costUsd: null });
  });

  it("fails closed when the server is misconfigured", async () => {
    const missingKey = setup({
      addPinyin: async () => {
        throw new MissingConfigError("LLM_API_KEY");
      },
    });
    expect((await missingKey.handler(req({ text: "你好" }))).status).toBe(500);
    const noPassword = setup({
      checkPassword: () => {
        throw new Error("no password");
      },
    });
    expect((await noPassword.handler(req({ text: "你好" }))).status).toBe(500);
  });
});
