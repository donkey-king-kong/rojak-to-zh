import { MissingConfigError } from "../translation/config";
import type { Segment, Usage } from "../translation/types";
import type { RateLimiter } from "./rate-limiter";
import { clientKey, type LogEntry } from "./translate-handler";

/** A 4,000-character English text translates to well under this much Chinese. */
export const MAX_PINYIN_CHARS = 6000;

export type PinyinHandlerDeps = {
  /** Pinyin for already translated Chinese; null when none could be made. */
  addPinyin(text: string, options: { signal: AbortSignal; onUsage: (usage: Usage) => void }): Promise<Segment[] | null>;
  /** Returns whether `given` matches. May throw (no password configured). */
  checkPassword(given: string): boolean;
  price(usage: Usage): number | null;
  rateLimiter: RateLimiter;
  now(): number;
  log(entry: LogEntry): void;
  timeoutMs: number;
};

const ERRORS = {
  rate_limited: [429, "Too many requests. Please wait a moment and try again."],
  wrong_password: [401, "That password isn't right. Please try again."],
  server_misconfigured: [500, "The server isn't set up correctly. Please tell the site owner."],
  invalid_input: [400, "Please send the Chinese text."],
  text_too_long: [413, "That text is too long."],
} as const;

/**
 * POST /api/pinyin: { text } → { pinyin, costUsd }, for a long translation
 * that came back without pinyin (ADR-0008). Behind the same password and a
 * rate limit. Pinyin problems are never an error: they come back as null.
 */
export function createPinyinHandler(deps: PinyinHandlerDeps) {
  return async function handle(request: Request): Promise<Response> {
    const start = deps.now();
    function respond(status: number, body: unknown, extra: Record<string, string> = {}, code?: string, reason?: LogEntry["reason"]) {
      deps.log({ status, ...(code && { code }), ...(reason && { reason }), ms: deps.now() - start });
      return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
      });
    }
    function fail(code: keyof typeof ERRORS, extra: Record<string, string> = {}, reason?: LogEntry["reason"]) {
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

    let text: unknown;
    try {
      text = ((await request.json()) as { text?: unknown } | null)?.text;
    } catch {
      return fail("invalid_input");
    }
    if (typeof text !== "string" || text.trim() === "") return fail("invalid_input");
    if ([...text].length > MAX_PINYIN_CHARS) return fail("text_too_long");

    let usage: Usage | undefined;
    const onUsage = (u: Usage) => {
      usage = {
        inputCacheHit: (usage?.inputCacheHit ?? 0) + u.inputCacheHit,
        inputCacheMiss: (usage?.inputCacheMiss ?? 0) + u.inputCacheMiss,
        output: (usage?.output ?? 0) + u.output,
      };
    };
    let pinyin: Segment[] | null = null;
    try {
      pinyin = await deps.addPinyin(text, { signal: AbortSignal.timeout(deps.timeoutMs), onUsage });
    } catch (error) {
      if (error instanceof MissingConfigError) {
        return fail("server_misconfigured", {}, `missing_${error.variable}`);
      }
      // Anything else: the translation stays, just without pinyin.
    }
    return respond(200, { pinyin, costUsd: usage ? deps.price(usage) : null });
  };
}
