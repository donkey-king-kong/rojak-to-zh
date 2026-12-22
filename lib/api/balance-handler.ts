import { MissingConfigError } from "../translation/config";
import { BalanceError, type AccountBalance } from "../translation/balance";
import type { RateLimiter } from "./rate-limiter";

/** Never contains balances, passwords, IPs or keys (ADR-0007). */
export type BalanceLogEntry = { status: number; code?: string; reason?: string; ms: number };

export type BalanceHandlerDeps = {
  getBalance(options: { signal: AbortSignal }): Promise<AccountBalance>;
  /** Returns whether `given` matches. May throw (no password configured). */
  checkPassword(given: string): boolean;
  rateLimiter: RateLimiter;
  now(): number;
  log(entry: BalanceLogEntry): void;
  timeoutMs: number;
};

const ERRORS = {
  rate_limited: [429, "Too many requests. Please wait a moment and try again."],
  wrong_password: [401, "That password isn't right. Please try again."],
  server_misconfigured: [500, "The server isn't set up correctly. Please tell the site owner."],
  balance_unavailable: [502, "Couldn't read the balance right now."],
} as const;

const clientKey = (request: Request) =>
  request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

/**
 * GET /api/balance: the provider account balance, behind the same password and
 * a rate limit as translation. The key never leaves the server.
 */
export function createBalanceHandler(deps: BalanceHandlerDeps) {
  return async function handle(request: Request): Promise<Response> {
    const start = deps.now();
    function respond(status: number, body: unknown, extra: Record<string, string> = {}, code?: string, reason?: string) {
      deps.log({ status, ...(code && { code }), ...(reason && { reason }), ms: deps.now() - start });
      return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
      });
    }
    function fail(code: keyof typeof ERRORS, extra: Record<string, string> = {}, reason?: string) {
      const [status, message] = ERRORS[code];
      return respond(status, { error: { code, message } }, extra, code, reason);
    }

    const limit = deps.rateLimiter.check(clientKey(request), start);
    if (!limit.allowed) return fail("rate_limited", { "Retry-After": String(limit.retryAfterSeconds) });

    let passwordOk: boolean;
    try {
      passwordOk = deps.checkPassword(request.headers.get("x-app-password") ?? "");
    } catch {
      return fail("server_misconfigured", {}, "missing_app_password");
    }
    if (!passwordOk) return fail("wrong_password");

    try {
      const balance = await deps.getBalance({ signal: AbortSignal.timeout(deps.timeoutMs) });
      return respond(200, balance);
    } catch (error) {
      if (error instanceof MissingConfigError) {
        return fail("server_misconfigured", {}, `missing_${error.variable}`);
      }
      return fail("balance_unavailable", {}, error instanceof BalanceError ? error.reason : "unexpected");
    }
  };
}
