import { describe, expect, it } from "vitest";
import { MissingConfigError } from "../translation/config";
import { TranslationError } from "../translation/errors";
import { LONG_SOURCE_CHARS } from "../translation/prompt";
import type { TranslateInput } from "../translation/types";
import { createRateLimiter } from "./rate-limiter";
import {
  createTranslateHandler,
  ServerMisconfiguredError,
  type LogEntry,
  type TranslateHandlerDeps,
} from "./translate-handler";

const PASSWORD = "correct-horse";

function setup(overrides: Partial<TranslateHandlerDeps> = {}) {
  const clock = { t: 1_000_000 };
  const logs: LogEntry[] = [];
  const calls: { input: TranslateInput; signal?: AbortSignal }[] = [];
  const deps: TranslateHandlerDeps = {
    translate: async (input, options) => {
      calls.push({ input, signal: options.signal });
      return { translation: "你好", segments: [{ text: "你好", pinyin: "nǐ hǎo" }] };
    },
    checkPassword: (given) => given === PASSWORD,
    price: () => null,
    rateLimiter: createRateLimiter({ perMinute: 10, perDay: 200 }),
    now: () => clock.t,
    log: (entry) => logs.push(entry),
    timeoutMs: 1000,
    ...overrides,
  };
  const handler = createTranslateHandler(deps);
  return { handler, clock, logs, calls };
}

function req(
  body: unknown,
  headers: Record<string, string> = {},
  raw = false,
): Request {
  return new Request("http://localhost/api/translate", {
    method: "POST",
    headers: { "x-app-password": PASSWORD, "x-forwarded-for": "1.1.1.1", ...headers },
    body: raw ? (body as string) : JSON.stringify(body),
  });
}

const valid = { sourceText: "Eat already?", targetVariety: "mainland" };

async function errorOf(res: Response) {
  const json = await res.json();
  return json.error as { code: string; message: string };
}

describe("success", () => {
  it("returns 200 with the translation, its pinyin and no-store", async () => {
    const { handler, calls } = setup();
    const res = await handler(req({ ...valid, contextNote: "chat with friend" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      translation: "你好",
      pinyin: [{ text: "你好", pinyin: "nǐ hǎo" }],
      costUsd: null,
    });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("Content-Type")).toMatch(/application\/json/);
    expect(calls[0].input).toEqual({
      sourceText: "Eat already?",
      contextNote: "chat with friend",
      targetVariety: "mainland",
    });
  });

  it("accepts sg-my, ignores unknown fields and treats a blank note as absent", async () => {
    const { handler, calls } = setup();
    const res = await handler(
      req({ sourceText: "Hi", targetVariety: "sg-my", contextNote: "  \n", extra: 1 }),
    );
    expect(res.status).toBe(200);
    expect(calls[0].input).toEqual({ sourceText: "Hi", targetVariety: "sg-my" });
  });
});

describe("pinyin", () => {
  it("still succeeds, with pinyin null, when the model's pinyin was unusable", async () => {
    const { handler } = setup({
      translate: async () => ({ translation: "好", segments: null }),
    });
    const res = await handler(req(valid));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ translation: "好", pinyin: null, costUsd: null });
  });
});

describe("cost", () => {
  const usage = { inputCacheHit: 100, inputCacheMiss: 20, output: 30 };

  it("prices the translation's token usage", async () => {
    const priced: unknown[] = [];
    const { handler } = setup({
      translate: async () => ({ translation: "好", segments: null, usage }),
      price: (u) => (priced.push(u), 0.0012),
    });
    const body = await (await handler(req(valid))).json();
    expect(body.costUsd).toBe(0.0012);
    expect(priced).toEqual([usage]);
  });

  it("returns costUsd null when the provider reported no usage", async () => {
    const { handler } = setup({
      translate: async () => ({ translation: "好", segments: null }),
      price: () => 1,
    });
    expect((await (await handler(req(valid))).json()).costUsd).toBeNull();
  });
});

describe("password", () => {
  it.each([
    ["missing", {}],
    ["wrong", { "x-app-password": "nope" }],
  ])("returns 401 wrong_password when %s", async (_n, headers) => {
    const { handler, calls } = setup();
    const request = new Request("http://localhost/api/translate", {
      method: "POST",
      headers: { "x-forwarded-for": "1.1.1.1", ...headers },
      body: JSON.stringify(valid),
    });
    const res = await handler(request);
    expect(res.status).toBe(401);
    expect((await errorOf(res)).code).toBe("wrong_password");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(calls).toHaveLength(0);
  });

  it("fails closed with 500 server_misconfigured and never translates", async () => {
    const { handler, calls } = setup({
      checkPassword: () => {
        throw new ServerMisconfiguredError();
      },
    });
    const res = await handler(req(valid));
    expect(res.status).toBe(500);
    expect((await errorOf(res)).code).toBe("server_misconfigured");
    expect(calls).toHaveLength(0);
  });
});

describe("validation", () => {
  it.each([
    ["bad json", "{not json", true],
    ["non-object body", [], false],
    ["null body", null, false],
    ["missing sourceText", { targetVariety: "mainland" }, false],
    ["non-string sourceText", { sourceText: 5, targetVariety: "mainland" }, false],
    ["empty sourceText", { sourceText: "", targetVariety: "mainland" }, false],
    ["whitespace sourceText", { sourceText: " \n\t", targetVariety: "mainland" }, false],
    ["unknown variety", { sourceText: "Hi", targetVariety: "tw" }, false],
    ["missing variety", { sourceText: "Hi" }, false],
    ["non-string contextNote", { ...valid, contextNote: 3 }, false],
  ])("returns 400 invalid_input: %s", async (_n, body, raw) => {
    const { handler, calls } = setup();
    const res = await handler(req(body, {}, raw));
    expect(res.status).toBe(400);
    expect((await errorOf(res)).code).toBe("invalid_input");
    expect(calls).toHaveLength(0);
  });

  it("returns 413 text_too_long for source text over 4000 code points", async () => {
    const { handler, calls } = setup();
    const res = await handler(req({ ...valid, sourceText: "a".repeat(4001) }));
    expect(res.status).toBe(413);
    expect((await errorOf(res)).code).toBe("text_too_long");
    expect(calls).toHaveLength(0);
  });

  it("returns 413 for a context note over 300 code points", async () => {
    const { handler } = setup();
    const res = await handler(req({ ...valid, contextNote: "a".repeat(301) }));
    expect(res.status).toBe(413);
    expect((await errorOf(res)).code).toBe("text_too_long");
  });

  it("counts Unicode code points, not UTF-16 units", async () => {
    const { handler } = setup();
    // 4000 astral characters are 8000 UTF-16 units but exactly 4000 code points.
    const ok = await handler(req({ ...valid, sourceText: "😀".repeat(4000) }));
    expect(ok.status).toBe(200);
    const tooLong = await handler(req({ ...valid, sourceText: "😀".repeat(4001) }));
    expect(tooLong.status).toBe(413);
    const note = await handler(req({ ...valid, contextNote: "😀".repeat(300) }));
    expect(note.status).toBe(200);
  });
});

describe("translation failures", () => {
  it.each([
    ["TranslationError", () => new TranslationError("provider said sk-secret")],
    ["unexpected error", () => new Error("boom sk-secret")],
  ])("returns 502 translation_failed on %s without leaking the message", async (_n, make) => {
    const { handler } = setup({
      translate: async () => {
        throw make();
      },
    });
    const res = await handler(req(valid));
    expect(res.status).toBe(502);
    const text = JSON.stringify(await res.json());
    expect(text).toContain("translation_failed");
    expect(text).not.toContain("sk-secret");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("times out via the abort signal and returns 502", async () => {
    const { handler, calls } = setup({
      timeoutMs: 20,
      translate: (_input, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(new TranslationError("aborted")));
        }),
    });
    const res = await handler(req(valid));
    expect(res.status).toBe(502);
    expect((await errorOf(res)).code).toBe("translation_failed");
    expect(calls).toHaveLength(0); // overridden translate records nothing
  });

  it.each([
    ["provider status", () => new TranslationError("x", "provider_status_401"), "provider_status_401"],
    ["unreachable provider", () => new TranslationError("x", "provider_unreachable"), "provider_unreachable"],
    ["bad body", () => new TranslationError("x", "bad_response"), "bad_response"],
    ["empty output", () => new TranslationError("x", "empty_output"), "empty_output"],
    ["unexpected error", () => new Error("boom"), "unexpected"],
  ])("logs a fixed reason for a %s", async (_n, make, reason) => {
    const { handler, logs } = setup({
      translate: async () => {
        throw make();
      },
    });
    const res = await handler(req(valid));
    expect(res.status).toBe(502);
    expect(logs).toEqual([{ status: 502, code: "translation_failed", reason, ms: 0 }]);
  });

  it("logs reason timeout when the request times out", async () => {
    const { handler, logs } = setup({
      timeoutMs: 20,
      translate: () => new Promise(() => {}),
    });
    await handler(req(valid));
    expect(logs[0]).toMatchObject({ status: 502, reason: "timeout" });
  });

  it("returns 500 server_misconfigured when an LLM_* variable is missing", async () => {
    const { handler, logs } = setup({
      translate: async () => {
        throw new MissingConfigError("LLM_MODEL");
      },
    });
    const res = await handler(req(valid));
    expect(res.status).toBe(500);
    expect((await errorOf(res)).code).toBe("server_misconfigured");
    expect(logs).toEqual([
      { status: 500, code: "server_misconfigured", reason: "missing_LLM_MODEL", ms: 0 },
    ]);
  });

  it("passes an abort signal to translate", async () => {
    const { handler, calls } = setup();
    await handler(req(valid));
    expect(calls[0].signal).toBeInstanceOf(AbortSignal);
    expect(calls[0].signal?.aborted).toBe(false);
  });
});

describe("rate limiting", () => {
  it("returns 429 with Retry-After after 10 requests in a minute, then resets", async () => {
    const { handler, clock } = setup();
    for (let i = 0; i < 10; i++) {
      expect((await handler(req(valid))).status).toBe(200);
    }
    clock.t += 20_000;
    const limited = await handler(req(valid));
    expect(limited.status).toBe(429);
    expect((await errorOf(limited)).code).toBe("rate_limited");
    expect(limited.headers.get("Retry-After")).toBe("40");
    expect(limited.headers.get("Cache-Control")).toBe("no-store");

    clock.t += 40_000; // window expired
    expect((await handler(req(valid))).status).toBe(200);
  });

  it("enforces 200 per day across minute windows", async () => {
    const { handler, clock } = setup();
    for (let i = 0; i < 200; i++) {
      if (i > 0 && i % 10 === 0) clock.t += 61_000;
      expect((await handler(req(valid))).status).toBe(200);
    }
    clock.t += 61_000;
    const limited = await handler(req(valid));
    expect(limited.status).toBe(429);
    const retry = Number(limited.headers.get("Retry-After"));
    expect(retry).toBeGreaterThan(60);

    clock.t += 24 * 60 * 60 * 1000;
    expect((await handler(req(valid))).status).toBe(200);
  });

  it("limits each IP separately, using the first x-forwarded-for entry", async () => {
    const { handler } = setup();
    const a = { "x-forwarded-for": "2.2.2.2, 9.9.9.9" };
    for (let i = 0; i < 10; i++) await handler(req(valid, a));
    expect((await handler(req(valid, a))).status).toBe(429);
    expect((await handler(req(valid, { "x-forwarded-for": "3.3.3.3" }))).status).toBe(200);
    // Same first entry, different proxy chain: still the same client.
    expect(
      (await handler(req(valid, { "x-forwarded-for": "2.2.2.2, 8.8.8.8" }))).status,
    ).toBe(429);
  });

  it("buckets requests without x-forwarded-for under 'unknown'", async () => {
    const { handler } = setup();
    const noIp = () =>
      new Request("http://localhost/api/translate", {
        method: "POST",
        headers: { "x-app-password": PASSWORD },
        body: JSON.stringify(valid),
      });
    for (let i = 0; i < 10; i++) await handler(noIp());
    expect((await handler(noIp())).status).toBe(429);
  });

  it("runs before the password check, so wrong passwords count and get limited", async () => {
    const { handler, calls } = setup();
    for (let i = 0; i < 10; i++) {
      expect((await handler(req(valid, { "x-app-password": "bad" }))).status).toBe(401);
    }
    // Even the correct password is now rejected with 429, not accepted.
    expect((await handler(req(valid))).status).toBe(429);
    expect(calls).toHaveLength(0);
  });
});

describe("logging (ADR-0007)", () => {
  it("writes exactly one entry per request with status, optional code and ms", async () => {
    const { handler, clock, logs } = setup({
      translate: async () => {
        clock.t += 120;
        return { translation: "好", segments: null };
      },
    });
    await handler(req(valid));
    await handler(req(valid, { "x-app-password": "bad" }));
    expect(logs).toEqual([
      { status: 200, ms: 120 },
      { status: 401, code: "wrong_password", ms: 0 },
    ]);
  });

  it("logs one entry for rate limited, invalid, too long and failed requests", async () => {
    const { handler, logs } = setup({
      translate: async () => {
        throw new Error("x");
      },
    });
    await handler(req("{", {}, true));
    await handler(req({ ...valid, sourceText: "a".repeat(5000) }));
    await handler(req(valid));
    expect(logs.map((l) => [l.status, l.code])).toEqual([
      [400, "invalid_input"],
      [413, "text_too_long"],
      [502, "translation_failed"],
    ]);
  });

  it("never logs text, translation, password, IP or key", async () => {
    const SECRET_TEXT = "distinctive-source-text-xyz";
    const SECRET_NOTE = "distinctive-note-abc";
    const { handler, logs } = setup({
      translate: async (input) => {
        if (input.sourceText.includes("fail")) {
          throw new TranslationError("sk-key-123 distinctive-source-text-xyz");
        }
        return {
          translation: "distinctive-translation-qrs",
          segments: [{ text: "distinctive-translation-qrs", pinyin: null }],
        };
      },
    });
    const headers = { "x-forwarded-for": "7.7.7.7", "x-app-password": "wrong-pass-999" };
    await handler(req({ sourceText: SECRET_TEXT, contextNote: SECRET_NOTE, targetVariety: "sg-my" }));
    await handler(req({ sourceText: SECRET_TEXT, targetVariety: "sg-my" }, headers));
    await handler(req({ sourceText: `${SECRET_TEXT} fail`, targetVariety: "sg-my" }));
    const dump = JSON.stringify(logs);
    expect(logs).toHaveLength(3);
    for (const secret of [
      SECRET_TEXT,
      SECRET_NOTE,
      "distinctive-translation-qrs",
      "wrong-pass-999",
      PASSWORD,
      "7.7.7.7",
      "1.1.1.1",
      "sk-key-123",
    ]) {
      expect(dump).not.toContain(secret);
    }
  });
});

describe("long text", () => {
  it("asks for the Chinese only and says the pinyin comes later", async () => {
    const seen: boolean[] = [];
    const { handler } = setup({
      translate: async (_input, options) => {
        seen.push(options.withPinyin);
        return { translation: "好", segments: null };
      },
    });
    const long = await handler(req({ ...valid, sourceText: "a".repeat(LONG_SOURCE_CHARS + 1) }));
    expect(await long.json()).toEqual({ translation: "好", pinyin: null, costUsd: null, pinyinLater: true });
    const short = await handler(req({ ...valid, sourceText: "a".repeat(LONG_SOURCE_CHARS) }));
    expect(await short.json()).toEqual({ translation: "好", pinyin: null, costUsd: null });
    expect(seen).toEqual([false, true]);
  });
});

describe("word lists", () => {
  it("passes clean lists on", async () => {
    const { handler, calls } = setup();
    await handler(req({ ...valid, keepWords: [" app "], translateWords: [] }));
    expect(calls[0].input).toEqual({ ...valid, keepWords: ["app"] });
  });

  it("rejects a malformed list", async () => {
    const { handler, calls } = setup();
    const res = await handler(req({ ...valid, translateWords: "app" }));
    expect(res.status).toBe(400);
    expect((await errorOf(res)).code).toBe("invalid_input");
    expect(calls).toHaveLength(0);
  });
});

describe("formality", () => {
  it("passes a known register on and rejects any other", async () => {
    const { handler, calls } = setup();
    await handler(req({ ...valid, formality: "polite" }));
    expect(calls[0].input).toEqual({ ...valid, formality: "polite" });
    expect((await handler(req({ ...valid, formality: "royal" }))).status).toBe(400);
    expect(calls).toHaveLength(1);
  });
});

describe("direction", () => {
  it("translates long Chinese to English in one step, without pinyin", async () => {
    const seen: unknown[] = [];
    const { handler } = setup({
      translate: async (input, options) => {
        seen.push(input.direction, options.withPinyin);
        return { translation: "Hello", segments: null };
      },
    });
    const res = await handler(req({ ...valid, direction: "zh-en", sourceText: "好".repeat(LONG_SOURCE_CHARS + 1) }));
    expect(await res.json()).toEqual({ translation: "Hello", pinyin: null, costUsd: null });
    expect(seen).toEqual(["zh-en", false]);
  });

  it("rejects an unknown direction", async () => {
    const { handler } = setup();
    expect((await handler(req({ ...valid, direction: "zh-fr" }))).status).toBe(400);
  });
});
