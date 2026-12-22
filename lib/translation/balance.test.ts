import { describe, expect, it, vi } from "vitest";
import { BalanceError, fetchBalance } from "./balance";

const KEY = "sk-secret-key-123";

function withResponse(response: Response | Error) {
  const fetchMock = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  return {
    fetchMock,
    run: () => fetchBalance({ baseUrl: "https://api.deepseek.com/", apiKey: KEY, fetch: fetchMock as unknown as typeof fetch }),
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("fetchBalance", () => {
  it("GETs /user/balance with the key and parses the string amounts", async () => {
    const { run, fetchMock } = withResponse(
      json({
        is_available: true,
        balance_infos: [{ currency: "USD", total_balance: "4.82", granted_balance: "0.50", topped_up_balance: "4.32" }],
      }),
    );
    expect(await run()).toEqual({
      available: true,
      balances: [{ currency: "USD", total: 4.82, granted: 0.5, toppedUp: 4.32 }],
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.deepseek.com/user/balance");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
  });

  it.each([
    ["a network failure", new Error(`boom ${KEY}`), "unreachable"],
    ["a non-200 status", json({}, 401), "status_401"],
    ["unreadable JSON", new Response("not json", { status: 200 }), "bad_response"],
    ["a missing list", json({ is_available: true }), "bad_response"],
    ["a non-numeric amount", json({ is_available: true, balance_infos: [{ currency: "USD", total_balance: "x", granted_balance: "0", topped_up_balance: "0" }] }), "bad_response"],
  ])("fails with a fixed reason on %s, never echoing the key", async (_name, response, reason) => {
    const { run } = withResponse(response as Response | Error);
    const error = await run().catch((e) => e);
    expect(error).toBeInstanceOf(BalanceError);
    expect(error.reason).toBe(reason);
    expect(String(error.message)).not.toContain(KEY);
  });
});
