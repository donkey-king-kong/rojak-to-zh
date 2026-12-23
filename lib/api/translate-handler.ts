import { MissingConfigError } from "../translation/config";
import { TranslationError, type FailureReason } from "../translation/errors";
import { LONG_SOURCE_CHARS } from "../translation/prompt";
import { isDirection } from "../translation/direction";
import { parseWords } from "../translation/words";
import type { RateLimiter } from "./rate-limiter";
import { isFormality, type TargetVariety, type TranslateInput, type Translation, type Usage } from "../translation/types";

export const MAX_SOURCE_CHARS = 4000;
export const MAX_NOTE_CHARS = 300;

/** Thrown by `checkPassword` when the server has no password configured. */
export class ServerMisconfiguredError extends Error {
  constructor() {
    super("APP_PASSWORD is not set.");
    this.name = "ServerMisconfiguredError";
  }
}

/** Fixed codes explaining a 500/502, for debugging deploys. Never free text. */
export type LogReason = FailureReason | "missing_app_password" | `missing_${string}`;

/** Never contains text, translations, passwords, IPs or keys (ADR-0007). */
export type LogEntry = { status: number; code?: string; reason?: LogReason; ms: number };

export type TranslateHandlerDeps = {
  /** `withPinyin: false` for long text: the Chinese only, pinyin from /api/pinyin afterwards. */
  translate(input: TranslateInput, options: { signal: AbortSignal; withPinyin: boolean }): Promise<Translation>;
  /** Returns whether `given` matches. May throw ServerMisconfiguredError. */
  checkPassword(given: string): boolean;
  /** The USD cost of `usage`, or null when the model's prices are unknown. */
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
  invalid_input: [400, "Please enter some text and choose a target variety."],
  text_too_long: [413, "That text is too long. Please shorten it and try again."],
  translation_failed: [502, "The translation didn't work. Please try again."],
} as const;

type ErrorCode = keyof typeof ERRORS;

const VARIETIES: readonly TargetVariety[] = ["mainland", "sg-my"];

function length(s: string): number {
  return [...s].length;
}

type Parsed =
  | { ok: true; input: TranslateInput }
  | { ok: false; code: "invalid_input" | "text_too_long" };

function parseBody(body: unknown): Parsed {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, code: "invalid_input" };
  }
  const { sourceText, contextNote, targetVariety, formality, direction, ...rest } = body as Record<string, unknown>;
  if (
    typeof sourceText !== "string" ||
    sourceText.trim() === "" ||
    !VARIETIES.includes(targetVariety as TargetVariety) ||
    (contextNote !== undefined && typeof contextNote !== "string") ||
    (formality !== undefined && !isFormality(formality)) ||
    (direction !== undefined && !isDirection(direction))
  ) {
    return { ok: false, code: "invalid_input" };
  }
  const keepWords = parseWords(rest.keepWords);
  const translateWords = parseWords(rest.translateWords);
  if (!keepWords || !translateWords) return { ok: false, code: "invalid_input" };
  if (length(sourceText) > MAX_SOURCE_CHARS) return { ok: false, code: "text_too_long" };
  if (typeof contextNote === "string" && length(contextNote) > MAX_NOTE_CHARS) {
    return { ok: false, code: "text_too_long" };
  }
  const note = typeof contextNote === "string" && contextNote.trim() !== "" ? contextNote : undefined;
  return {
    ok: true,
    input: {
      sourceText,
      ...(note !== undefined && { contextNote: note }),
      targetVariety: targetVariety as TargetVariety,
      ...(direction === "zh-en" && { direction }),
      ...(isFormality(formality) && { formality }),
      ...(keepWords.length > 0 && { keepWords }),
      ...(translateWords.length > 0 && { translateWords }),
    },
  };
}

export function clientKey(request: Request): string {
  const first = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return first || "unknown";
}

export function createTranslateHandler(deps: TranslateHandlerDeps) {
  return async function handle(request: Request): Promise<Response> {
    const start = deps.now();

    function respond(
      status: number,
      body: unknown,
      extra: Record<string, string> = {},
      code?: string,
      reason?: LogReason,
    ) {
      deps.log({ status, ...(code && { code }), ...(reason && { reason }), ms: deps.now() - start });
      return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
      });
    }

    function fail(code: ErrorCode, extra: Record<string, string> = {}, reason?: LogReason) {
      const [status, message] = ERRORS[code];
      return respond(status, { error: { code, message } }, extra, code, reason);
    }

    // 1. Rate limit first, so password guessing is limited too.
    const limit = deps.rateLimiter.check(clientKey(request), start);
    if (!limit.allowed) {
      return fail("rate_limited", { "Retry-After": String(limit.retryAfterSeconds) });
    }

    // 2. Password (fails closed when the server has none).
    let passwordOk: boolean;
    try {
      passwordOk = deps.checkPassword(request.headers.get("x-app-password") ?? "");
    } catch {
      return fail("server_misconfigured", {}, "missing_app_password");
    }
    if (!passwordOk) return fail("wrong_password");

    // 3. Validate.
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return fail("invalid_input");
    }
    const parsed = parseBody(body);
    if (!parsed.ok) return fail(parsed.code);

    // 4. Translate with a timeout. Never expose or log the error itself.
    const signal = AbortSignal.timeout(deps.timeoutMs);
    const aborted = new Promise<never>((_resolve, reject) => {
      signal.addEventListener(
        "abort",
        () => reject(new TranslationError("Timed out.", "timeout")),
        { once: true },
      );
    });
    const toEnglish = parsed.input.direction === "zh-en";
    const withPinyin = !toEnglish && length(parsed.input.sourceText) <= LONG_SOURCE_CHARS;
    try {
      const { translation, segments, usage } = await Promise.race([
        deps.translate(parsed.input, { signal, withPinyin }),
        aborted,
      ]);
      if (typeof translation !== "string" || translation === "") {
        return fail("translation_failed", {}, "empty_output");
      }
      const costUsd = usage ? deps.price(usage) : null;
      return respond(200, {
        translation,
        pinyin: segments,
        costUsd,
        ...(!withPinyin && !toEnglish && { pinyinLater: true }),
      });
    } catch (error) {
      // A missing LLM_* variable is a deploy mistake, not a passing failure.
      if (error instanceof MissingConfigError) {
        return fail("server_misconfigured", {}, `missing_${error.variable}`);
      }
      const reason: FailureReason = signal.aborted
        ? "timeout"
        : error instanceof TranslationError
          ? error.reason
          : "unexpected";
      return fail("translation_failed", {}, reason);
    }
  };
}
