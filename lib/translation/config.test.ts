import { describe, expect, it } from "vitest";
import { createChatClientFromEnv, MissingConfigError } from "./config";

const ENV = {
  LLM_BASE_URL: "https://llm.example.com/",
  LLM_API_KEY: "sk-test",
  LLM_MODEL: "chat-model",
};

function recordingFetch() {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(
      JSON.stringify({ choices: [{ message: { content: "好" } }] }),
      { status: 200 },
    );
  }) as unknown as typeof globalThis.fetch;
  return { calls, fetch };
}

describe("createChatClientFromEnv", () => {
  it("sends the model, temperature 1.3 and thinking disabled and JSON output on every request", async () => {
    const { calls, fetch } = recordingFetch();
    const chat = createChatClientFromEnv(ENV, { fetch });

    await chat.complete([{ role: "user", content: "hi" }]);

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://llm.example.com/chat/completions");
    expect(calls[0].body).toMatchObject({
      model: "chat-model",
      temperature: 1.3,
      thinking: { type: "disabled" },
      response_format: { type: "json_object" },
      max_tokens: 32_768,
    });
  });

  it.each(["LLM_BASE_URL", "LLM_API_KEY", "LLM_MODEL"])(
    "throws MissingConfigError naming %s when it is missing or blank",
    (name) => {
      expect(() => createChatClientFromEnv({ ...ENV, [name]: " " })).toThrow(
        MissingConfigError,
      );
      expect(() => createChatClientFromEnv({ ...ENV, [name]: undefined })).toThrow(
        name,
      );
    },
  );

  it("never puts the API key in the error message", () => {
    try {
      createChatClientFromEnv({ ...ENV, LLM_MODEL: undefined });
    } catch (error) {
      expect(String(error)).not.toContain("sk-test");
    }
  });
});
