import { describe, expect, it } from "vitest";
import { createBalanceHandler, type BalanceHandlerDeps, type BalanceLogEntry } from "./balance-handler";
import { createRateLimiter } from "./rate-limiter";
import { BalanceError } from "../translation/balance";
import { MissingConfigError } from "../translation/config";

const PASSWORD = "open-sesame";
const BALANCE = { available: true, balances: [{ currency: "USD", total: 4.82, granted: 0.5, toppedUp: 4.32 }] };

function setup(overrides: Partial<BalanceHandlerDeps> = {}) {
  const logs: BalanceLogEntry[] = [];
  let calls = 0;
  const handler = createBalanceHandler({
    getBalance: async () => (calls++, BALANCE),
    checkPassword: (given) => given === PASSWORD,
    rateLimiter: createRateLimiter({ perMinute: 2, perDay: 100 }),
    now: () => 0,
    log: (entry) => logs.push(entry),
    timeoutMs: 1000,
    ...overrides,
  });
  return { handler, logs, calls: () => calls };
}

const get = (password = PASSWORD) =>
  new Request("http://localhost/api/balance", { headers: { "x-app-password": password, "x-forwarded-for": "1.2.3.4" } });

describe("balance handler", () => {
  it("returns the balance with no-store", async () => {
    const { handler } = setup();
    const res = await handler(get());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(BALANCE);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("rejects a wrong password without asking the provider", async () => {
    const { handler, calls } = setup();
    const res = await handler(get("nope"));
    expect(res.status).toBe(401);
    expect(calls()).toBe(0);
  });

  it("rate limits before checking the password", async () => {
    const { handler } = setup();
    await handler(get("nope"));
    await handler(get("nope"));
    const res = await handler(get());
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBeTruthy();
  });

  it("fails closed when no password is configured", async () => {
    const { handler } = setup({ checkPassword: () => { throw new Error("unset"); } });
    expect((await handler(get())).status).toBe(500);
  });

  it("reports a missing LLM variable as misconfigured", async () => {
    const { handler, logs } = setup({ getBalance: async () => { throw new MissingConfigError("LLM_API_KEY"); } });
    expect((await handler(get())).status).toBe(500);
    expect(logs[0].reason).toBe("missing_LLM_API_KEY");
  });

  it("returns 502 when the provider can't be read, logging only a fixed reason", async () => {
    const { handler, logs } = setup({ getBalance: async () => { throw new BalanceError("status_401"); } });
    const res = await handler(get());
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe("balance_unavailable");
    expect(logs).toEqual([{ status: 502, code: "balance_unavailable", reason: "status_401", ms: 0 }]);
  });
});
