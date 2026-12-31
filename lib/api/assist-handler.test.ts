import { describe, expect, it } from "vitest";
import { MissingConfigError } from "../translation/config";
import { TranslationError } from "../translation/errors";
import {
  createAssistHandler,
  MAX_DESCRIPTION_CHARS,
  MAX_EXPLAIN_CHARS,
  parseExplainBody,
  parseFindWordsBody,
  type AssistHandlerDeps,
} from "./assist-handler";
import { createRateLimiter } from "./rate-limiter";
import type { LogEntry } from "./translate-handler";

const PASSWORD = "correct-horse";
type Deps = AssistHandlerDeps<{ description: string }, object>;

function setup(overrides: Partial<Deps> = {}) {
  const logs: LogEntry[] = [];
  const inputs: unknown[] = [];
  const handler = createAssistHandler({
    parse: parseFindWordsBody,
    run: async (input, { onUsage }) => {
      inputs.push(input);
      onUsage({ inputCacheHit: 0, inputCacheMiss: 100, output: 50 });
      return { words: [] };
    },
    checkPassword: (given) => given === PASSWORD,
    price: () => 0.002,
    rateLimiter: createRateLimiter({ perMinute: 10, perDay: 200 }),
    now: () => 0,
    log: (entry) => logs.push(entry),
    timeoutMs: 1000,
    ...overrides,
  } as Deps);
  return { handler, logs, inputs };
}

const good = { description: "secret feeling", targetVariety: "mainland" };
const req = (body: unknown = good, password = PASSWORD) =>
  new Request("http://localhost/api/find-words", {
    method: "POST",
    headers: { "x-app-password": password },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const failing = (error: Error) => ({ run: async () => Promise.reject(error) });

describe("assist handler", () => {
  it("returns the output with its cost and logs no text", async () => {
    const { handler, logs, inputs } = setup();
    const res = await handler(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ words: [], costUsd: 0.002 });
    expect(inputs).toEqual([good]);
    expect(JSON.stringify(logs)).not.toContain("secret");
  });

  it("rejects a wrong password without calling the model", async () => {
    const { handler, inputs } = setup();
    expect((await handler(req(good, "nope"))).status).toBe(401);
    expect(inputs).toEqual([]);
  });

  it.each([["not JSON", "{"], ["null", "null"], ["no text", { targetVariety: "mainland" }]])("rejects %s", async (_n, body) => {
    expect((await setup().handler(req(body))).status).toBe(400);
  });

  it("rate limits", async () => {
    const { handler } = setup({ rateLimiter: createRateLimiter({ perMinute: 1, perDay: 10 }) });
    await handler(req());
    expect((await handler(req())).status).toBe(429);
  });

  it("reports a model failure by its code only", async () => {
    const { handler, logs } = setup(failing(new TranslationError("private detail", "bad_response")));
    const res = await handler(req());
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain("private");
    expect(logs[0]).toMatchObject({ code: "assist_failed", reason: "bad_response" });
  });

  it("fails closed when the server is misconfigured", async () => {
    expect((await setup(failing(new MissingConfigError("LLM_API_KEY"))).handler(req())).status).toBe(500);
    const noPassword = setup({
      checkPassword: () => {
        throw new Error("none");
      },
    });
    expect((await noPassword.handler(req())).status).toBe(500);
  });
});

describe("request bodies", () => {
  const body = { chinese: "改天吧", english: "Another time", direction: "zh-en", targetVariety: "sg-my" };

  it("accepts an explain request, with or without a note", () => {
    expect(parseExplainBody({ ...body, contextNote: " " })).toEqual(body);
    expect(parseExplainBody({ ...body, contextNote: "landlord" })).toEqual({ ...body, contextNote: "landlord" });
  });

  it("refuses missing fields and text over the limits", () => {
    expect(parseExplainBody({ ...body, chinese: "" })).toBe("invalid_input");
    expect(parseExplainBody({ ...body, direction: "fr" })).toBe("invalid_input");
    expect(parseExplainBody({ ...body, english: "a".repeat(MAX_EXPLAIN_CHARS + 1) })).toBe("text_too_long");
    expect(parseFindWordsBody({ ...good, description: "a".repeat(MAX_DESCRIPTION_CHARS + 1) })).toBe("text_too_long");
  });
});
