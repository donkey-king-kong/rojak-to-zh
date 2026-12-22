import { describe, expect, it, vi } from "vitest";
import { createOpenAICompatibleClient } from "./client";
import { TranslationError } from "./errors";

const KEY = "sk-secret-key-123";
const TEXT = "private message text";
const messages = [
  { role: "system" as const, content: "sys" },
  { role: "user" as const, content: TEXT },
];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function setup(response: Response | (() => Promise<Response>)) {
  const fetchMock = vi.fn(
    typeof response === "function" ? response : async () => response,
  );
  const client = createOpenAICompatibleClient({
    baseUrl: "https://llm.example.com/v1/",
    apiKey: KEY,
    model: "test-model",
    fetch: fetchMock as unknown as typeof fetch,
  });
  return { client, fetchMock };
}

describe("createOpenAICompatibleClient", () => {
  it("POSTs a non-streaming chat completion and returns the message content", async () => {
    const { client, fetchMock } = setup(
      jsonResponse({ choices: [{ message: { content: "你好" } }] }),
    );
    expect(await client.complete(messages)).toBe("你好");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://llm.example.com/v1/chat/completions");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Bearer ${KEY}`);
    expect(headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({
      model: "test-model",
      messages,
      stream: false,
    });
  });

  it("sends temperature and extra body fields when configured", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: "好" } }] }),
    );
    const client = createOpenAICompatibleClient({
      baseUrl: "https://llm.example.com",
      apiKey: KEY,
      model: "m",
      temperature: 1.3,
      extraBody: { thinking: { type: "disabled" } },
      fetch: fetchMock as unknown as typeof fetch,
    });
    await client.complete(messages);
    const init = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init[1].body as string)).toMatchObject({
      temperature: 1.3,
      thinking: { type: "disabled" },
      stream: false,
    });
  });

  it("forwards the abort signal to fetch", async () => {
    const { client, fetchMock } = setup(
      jsonResponse({ choices: [{ message: { content: "好" } }] }),
    );
    const controller = new AbortController();
    await client.complete(messages, { signal: controller.signal });
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.signal).toBe(controller.signal);
  });

  it("throws a TranslationError on a non-2xx status without leaking secrets", async () => {
    const { client } = setup(
      new Response(`bad key ${KEY} for ${TEXT}`, { status: 401 }),
    );
    const error = await client.complete(messages).catch((e) => e);
    expect(error).toBeInstanceOf(TranslationError);
    expect(error.message).toContain("401");
    expect(error.reason).toBe("provider_status_401");
    expect(error.message).not.toContain(KEY);
    expect(error.message).not.toContain(TEXT);
  });

  it.each([
    ["not json", new Response("<html>", { status: 200 })],
    ["no choices", jsonResponse({})],
    ["empty choices", jsonResponse({ choices: [] })],
    ["no content", jsonResponse({ choices: [{ message: {} }] })],
    ["non-string content", jsonResponse({ choices: [{ message: { content: 5 } }] })],
  ])("throws a TranslationError on a malformed body: %s", async (_name, res) => {
    const { client } = setup(res);
    const error = await client.complete(messages).catch((e) => e);
    expect(error).toBeInstanceOf(TranslationError);
    expect(error.reason).toBe("bad_response");
    expect(error.message).not.toContain(KEY);
    expect(error.message).not.toContain(TEXT);
  });

  it("wraps network failures in a TranslationError without leaking secrets", async () => {
    const { client } = setup(async () => {
      throw new Error(`connect failed with ${KEY} and ${TEXT}`);
    });
    const error = await client.complete(messages).catch((e) => e);
    expect(error).toBeInstanceOf(TranslationError);
    expect(error.reason).toBe("provider_unreachable");
    expect(error.message).not.toContain(KEY);
    expect(error.message).not.toContain(TEXT);
  });
});

describe("usage reporting", () => {
  it("reports DeepSeek's cache hit and miss tokens and output tokens", async () => {
    const { client } = setup(
      jsonResponse({
        choices: [{ message: { content: "好" } }],
        usage: { prompt_tokens: 120, prompt_cache_hit_tokens: 100, prompt_cache_miss_tokens: 20, completion_tokens: 30 },
      }),
    );
    const onUsage = vi.fn();
    await client.complete(messages, { onUsage });
    expect(onUsage).toHaveBeenCalledWith({ inputCacheHit: 100, inputCacheMiss: 20, output: 30 });
  });

  it("counts all prompt tokens as misses when the provider doesn't split them", async () => {
    const { client } = setup(
      jsonResponse({ choices: [{ message: { content: "好" } }], usage: { prompt_tokens: 50, completion_tokens: 5 } }),
    );
    const onUsage = vi.fn();
    await client.complete(messages, { onUsage });
    expect(onUsage).toHaveBeenCalledWith({ inputCacheHit: 0, inputCacheMiss: 50, output: 5 });
  });

  it("reports usage even when the content is unusable, since it is still billed", async () => {
    const { client } = setup(jsonResponse({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 0 } }));
    const onUsage = vi.fn();
    await expect(client.complete(messages, { onUsage })).rejects.toBeInstanceOf(TranslationError);
    expect(onUsage).toHaveBeenCalledOnce();
  });

  it("reports nothing when the response has no usage", async () => {
    const { client } = setup(jsonResponse({ choices: [{ message: { content: "好" } }] }));
    const onUsage = vi.fn();
    await client.complete(messages, { onUsage });
    expect(onUsage).not.toHaveBeenCalled();
  });
});
