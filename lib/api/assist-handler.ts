import type { ExplainInput, FindWordsInput } from "../translation/assist-prompt";
import { MissingConfigError } from "../translation/config";
import { isDirection } from "../translation/direction";
import { TranslationError } from "../translation/errors";
import type { TargetVariety, Usage } from "../translation/types";
import type { RateLimiter } from "./rate-limiter";
import { clientKey, MAX_NOTE_CHARS, type LogEntry, type LogReason } from "./translate-handler";

export const MAX_DESCRIPTION_CHARS = 300;
/** Room for the translation of a 4,000-character source text, in either direction. */
export const MAX_EXPLAIN_CHARS = 20_000;

export type AssistHandlerDeps<Input, Output extends object> = {
  /** The checked input, or the reason it was refused. */
  parse(body: Record<string, unknown>): Input | "invalid_input" | "text_too_long";
  run(input: Input, options: { signal: AbortSignal; onUsage: (usage: Usage) => void }): Promise<Output>;
  /** Returns whether `given` matches. May throw (no password configured). */
  checkPassword(given: string): boolean;
  price(usage: Usage): number | null;
  rateLimiter: RateLimiter;
  now(): number;
  /** Never given text (ADR-0007). */
  log(entry: LogEntry): void;
  timeoutMs: number;
};

const ERRORS = {
  rate_limited: [429, "Too many requests. Please wait a moment and try again."],
  wrong_password: [401, "That password isn't right. Please try again."],
  server_misconfigured: [500, "The server isn't set up correctly. Please tell the site owner."],
  invalid_input: [400, "Please enter some text."],
  text_too_long: [413, "That text is too long. Please shorten it and try again."],
  assist_failed: [502, "The AI didn't answer properly. Please try again."],
} as const;

const length = (s: string) => [...s].length;
const isVariety = (v: unknown): v is TargetVariety => v === "mainland" || v === "sg-my";
const isFilled = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

export function parseExplainBody(body: Record<string, unknown>): ExplainInput | "invalid_input" | "text_too_long" {
  const { chinese, english, direction, contextNote, targetVariety } = body;
  if (
    !isFilled(chinese) ||
    !isFilled(english) ||
    !isDirection(direction) ||
    !isVariety(targetVariety) ||
    (contextNote !== undefined && typeof contextNote !== "string")
  ) {
    return "invalid_input";
  }
  if (Math.max(length(chinese), length(english)) > MAX_EXPLAIN_CHARS || length(contextNote ?? "") > MAX_NOTE_CHARS) {
    return "text_too_long";
  }
  return { chinese, english, direction, targetVariety, ...(isFilled(contextNote) && { contextNote }) };
}

export function parseFindWordsBody(body: Record<string, unknown>): FindWordsInput | "invalid_input" | "text_too_long" {
  const { description, targetVariety } = body;
  if (!isFilled(description) || !isVariety(targetVariety)) return "invalid_input";
  if (length(description) > MAX_DESCRIPTION_CHARS) return "text_too_long";
  return { description, targetVariety };
}

/**
 * The shared frame of POST /api/explain and /api/find-words (ADR-0016): rate
 * limit, password, input, one model call. Replies with `run`'s output and costUsd.
 */
export function createAssistHandler<Input extends object, Output extends object>(deps: AssistHandlerDeps<Input, Output>) {
  return async function handle(request: Request): Promise<Response> {
    const start = deps.now();
    function respond(status: number, body: unknown, extra: Record<string, string> = {}, code?: string, reason?: LogReason) {
      deps.log({ status, ...(code && { code }), ...(reason && { reason }), ms: deps.now() - start });
      return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
      });
    }
    function fail(code: keyof typeof ERRORS, extra: Record<string, string> = {}, reason?: LogReason) {
      const [status, message] = ERRORS[code];
      return respond(status, { error: { code, message } }, extra, code, reason);
    }

    // Before the password, so guessing is limited too.
    const limit = deps.rateLimiter.check(clientKey(request), start);
    if (!limit.allowed) return fail("rate_limited", { "Retry-After": String(limit.retryAfterSeconds) });

    let passwordOk: boolean;
    try {
      passwordOk = deps.checkPassword(request.headers.get("x-app-password") ?? "");
    } catch {
      return fail("server_misconfigured", {}, "missing_app_password");
    }
    if (!passwordOk) return fail("wrong_password");

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return fail("invalid_input");
    }
    if (typeof body !== "object" || body === null) return fail("invalid_input");
    const input = deps.parse(body as Record<string, unknown>);
    if (typeof input === "string") return fail(input);

    let usage: Usage | undefined;
    const onUsage = (u: Usage) => {
      usage = {
        inputCacheHit: (usage?.inputCacheHit ?? 0) + u.inputCacheHit,
        inputCacheMiss: (usage?.inputCacheMiss ?? 0) + u.inputCacheMiss,
        output: (usage?.output ?? 0) + u.output,
      };
    };
    const signal = AbortSignal.timeout(deps.timeoutMs);
    try {
      const output = await deps.run(input, { signal, onUsage });
      return respond(200, { ...output, costUsd: usage ? deps.price(usage) : null });
    } catch (error) {
      if (error instanceof MissingConfigError) return fail("server_misconfigured", {}, `missing_${error.variable}`);
      // Never expose or log the error itself.
      const reason = signal.aborted ? "timeout" : error instanceof TranslationError ? error.reason : "unexpected";
      return fail("assist_failed", {}, reason);
    }
  };
}
