import { describe, expect, it, vi } from "vitest";
import { formatCost, formatUsd, requestBalance, requestPinyin, requestTranslation } from "./translate-api";

function stub(response: Response | Error) {
  return vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

const base = {
  password: "pw",
  sourceText: "Eat already?",
  targetVariety: "mainland",
} as const;

describe("requestTranslation", () => {
  it("POSTs the body with the password header and returns the translation", async () => {
    const pinyin = [
      { text: "你", pinyin: "nǐ" },
      { text: "吃了吗", pinyin: "chī le ma" },
      { text: "？", pinyin: null },
    ];
    const fetchMock = stub(json({ translation: "你吃了吗？", pinyin }));
    const outcome = await requestTranslation(
      { ...base, contextNote: "texting a friend" },
      fetchMock as unknown as typeof fetch,
    );
    expect(outcome).toEqual({ ok: true, translation: "你吃了吗？", pinyin, costUsd: null, pinyinLater: false });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/translate");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers["x-app-password"]).toBe("pw");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({
      sourceText: "Eat already?",
      contextNote: "texting a friend",
      targetVariety: "mainland",
    });
  });

  it.each([
    ["null", null],
    ["absent", undefined],
    ["not a list", "hǎo"],
    ["a bad segment", [{ text: "好" }]],
    ["words that don't spell the translation", [{ text: "坏", pinyin: "huài" }]],
  ])("returns pinyin null when it is %s", async (_name, pinyin) => {
    const outcome = await requestTranslation(
      base,
      stub(json({ translation: "好", pinyin })) as unknown as typeof fetch,
    );
    expect(outcome).toEqual({ ok: true, translation: "好", pinyin: null, costUsd: null, pinyinLater: false });
  });

  it("omits a blank context note", async () => {
    const fetchMock = stub(json({ translation: "好" }));
    await requestTranslation(
      { ...base, contextNote: "   " },
      fetchMock as unknown as typeof fetch,
    );
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(init.body as string)).not.toHaveProperty("contextNote");
  });

  it.each([
    ["wrong_password", 401, "That password isn't right. Please try again."],
    ["invalid_input", 400, "Please enter some text and choose a target variety."],
    ["text_too_long", 413, "That text is too long. Please shorten it and try again."],
    ["translation_failed", 502, "The translation didn't work. Please try again."],
    ["server_misconfigured", 500, "The server isn't set up correctly."],
    ["rate_limited", 429, "Too many requests. Please wait a moment and try again."],
  ] as const)("maps %s with the server's message", async (code, status, message) => {
    const outcome = await requestTranslation(
      base,
      stub(json({ error: { code, message } }, status)) as unknown as typeof fetch,
    );
    expect(outcome).toEqual({ ok: false, code, message });
  });

  it("parses Retry-After on rate_limited", async () => {
    const outcome = await requestTranslation(
      base,
      stub(
        json({ error: { code: "rate_limited", message: "Slow down." } }, 429, {
          "Retry-After": "42",
        }),
      ) as unknown as typeof fetch,
    );
    expect(outcome).toEqual({
      ok: false,
      code: "rate_limited",
      message: "Slow down.",
      retryAfterSeconds: 42,
    });
  });

  it.each([["abc"], [""], ["-5"], ["0"]])(
    "ignores an invalid Retry-After (%j)",
    async (value) => {
      const outcome = await requestTranslation(
        base,
        stub(
          json({ error: { code: "rate_limited", message: "m" } }, 429, {
            "Retry-After": value,
          }),
        ) as unknown as typeof fetch,
      );
      expect(outcome).toMatchObject({ ok: false, code: "rate_limited" });
      expect(outcome).not.toHaveProperty("retryAfterSeconds");
    },
  );

  it("reports a network failure with its own message", async () => {
    const outcome = await requestTranslation(
      base,
      stub(new TypeError("Failed to fetch")) as unknown as typeof fetch,
    );
    expect(outcome).toEqual({
      ok: false,
      code: "network",
      message: "Can't reach the server. Check your connection.",
    });
  });

  it("falls back by status when the error body is not the contract shape", async () => {
    const outcome = await requestTranslation(
      base,
      stub(new Response("<html>Too Large</html>", { status: 413 })) as unknown as typeof fetch,
    );
    expect(outcome).toMatchObject({ ok: false, code: "text_too_long" });
    if (!outcome.ok) expect(outcome.message.length).toBeGreaterThan(0);
  });

  it("returns an unknown error for an unexpected status or a bad success body", async () => {
    const odd = await requestTranslation(
      base,
      stub(new Response("nope", { status: 503 })) as unknown as typeof fetch,
    );
    expect(odd).toMatchObject({ ok: false, code: "unknown" });
    const bad = await requestTranslation(
      base,
      stub(json({ nothing: true })) as unknown as typeof fetch,
    );
    expect(bad).toMatchObject({ ok: false, code: "unknown" });
  });
});

describe("translation cost", () => {
  it.each([
    [0.0012, 0.0012],
    [0, 0],
    [-1, null],
    ["0.1", null],
    [undefined, null],
  ])("reads costUsd %j as %j", async (given, expected) => {
    const fetchMock = stub(json({ translation: "好", pinyin: null, costUsd: given }));
    const outcome = await requestTranslation(base, fetchMock as unknown as typeof fetch);
    expect(outcome.ok && outcome.costUsd).toBe(expected);
  });
});

describe("pinyin later", () => {
  it("reads pinyinLater", async () => {
    const fetchMock = stub(json({ translation: "好", pinyin: null, costUsd: null, pinyinLater: true }));
    const outcome = await requestTranslation(base, fetchMock as unknown as typeof fetch);
    expect(outcome.ok && outcome.pinyinLater).toBe(true);
  });

  it("POSTs the text to /api/pinyin with the password", async () => {
    const pinyin = [{ text: "好", pinyin: "hǎo" }];
    const fetchMock = stub(json({ pinyin, costUsd: 0.002 }));
    expect(await requestPinyin("pw", "好", fetchMock as unknown as typeof fetch)).toEqual({ pinyin, costUsd: 0.002 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/pinyin");
    expect((init.headers as Record<string, string>)["x-app-password"]).toBe("pw");
    expect(JSON.parse(init.body as string)).toEqual({ text: "好" });
  });

  it.each([
    ["an error status", json({ error: { code: "rate_limited" } }, 429)],
    ["a network error", new Error("offline")],
    ["words that don't spell the text", json({ pinyin: [{ text: "坏", pinyin: "huài" }], costUsd: 0.001 })],
  ])("gives no pinyin on %s", async (_name, response) => {
    const outcome = await requestPinyin("pw", "好", stub(response) as unknown as typeof fetch);
    expect(outcome.pinyin).toBeNull();
  });
});

describe("requestBalance", () => {
  const balance = { available: true, balances: [{ currency: "USD", total: 4.82, granted: 0.5, toppedUp: 4.32 }] };

  it("GETs /api/balance with the password and returns the balances", async () => {
    const fetchMock = stub(json(balance));
    expect(await requestBalance("pw", fetchMock as unknown as typeof fetch)).toEqual({ ok: true, ...balance });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/balance");
    expect(init.headers).toEqual({ "x-app-password": "pw" });
  });

  it.each([
    ["a wrong password", json({}, 401), "wrong_password"],
    ["a server error", json({}, 502), "unavailable"],
    ["a network failure", new Error("offline"), "unavailable"],
    ["no balances", json({ available: true, balances: [] }), "unavailable"],
    ["a malformed balance", json({ available: true, balances: [{ currency: "USD", total: "4" }] }), "unavailable"],
  ])("handles %s", async (_name, response, code) => {
    const outcome = await requestBalance("pw", stub(response) as unknown as typeof fetch);
    expect(outcome).toEqual({ ok: false, code });
  });
});

describe("formatUsd", () => {
  it.each([
    [4.8231, "US$4.82"],
    [0, "US$0.00"],
  ])("%s → %s", (amount, text) => {
    expect(formatUsd(amount)).toBe(text);
  });
});

describe("formatCost", () => {
  it.each([
    [0.0127, "US$0.0127"],
    [0.0003, "US$0.0003"],
    [0, "US$0.00"],
    [1.5, "US$1.50"],
  ])("%s → %s", (amount, text) => {
    expect(formatCost(amount)).toBe(text);
  });
});
