import { parseExplanation, parseFoundWords, type Explanation, type FoundWord } from "../translation/assist-reply";
import type { ExplainInput, FindWordsInput } from "../translation/assist-prompt";
import type { Direction } from "../translation/direction";
import { validateSegments } from "../translation/segments";
import type { Formality, Segment, TargetVariety } from "../translation/types";

export const MAX_SOURCE_CHARS = 4000;
export const MAX_NOTE_CHARS = 300;
export const MAX_DESCRIPTION_CHARS = 300;

export type ApiErrorCode =
  | "wrong_password"
  | "invalid_input"
  | "text_too_long"
  | "rate_limited"
  | "server_misconfigured"
  | "translation_failed"
  | "assist_failed"
  | "network"
  | "unknown";

export type TranslateRequest = {
  password: string;
  sourceText: string;
  contextNote?: string;
  targetVariety: TargetVariety;
  direction?: Direction;
  formality?: Formality;
  keepWords?: string[];
  translateWords?: string[];
};

export type TranslateOutcome =
  | {
      ok: true;
      translation: string;
      pinyin: Segment[] | null;
      costUsd: number | null;
      /** Long text: the pinyin is not included and comes from `requestPinyin`. */
      pinyinLater: boolean;
    }
  | ApiFailure;

export type ApiFailure = { ok: false; code: ApiErrorCode; message: string; retryAfterSeconds?: number };

const SERVER_CODES: readonly ApiErrorCode[] = [
  "wrong_password",
  "invalid_input",
  "text_too_long",
  "rate_limited",
  "server_misconfigured",
  "translation_failed",
  "assist_failed",
];

const STATUS_FALLBACK: Record<number, ApiErrorCode> = {
  400: "invalid_input",
  401: "wrong_password",
  413: "text_too_long",
  429: "rate_limited",
  500: "server_misconfigured",
  502: "translation_failed",
};

const FALLBACK_MESSAGES: Record<ApiErrorCode, string> = {
  wrong_password: "That password isn't right. Please try again.",
  invalid_input: "Please enter some text and choose a target variety.",
  text_too_long: "That text is too long. Please shorten it and try again.",
  rate_limited: "Too many requests. Please wait a moment and try again.",
  server_misconfigured: "The server isn't set up correctly. Please tell the site owner.",
  translation_failed: "The translation didn't work. Please try again.",
  assist_failed: "The AI didn't answer properly. Please try again.",
  network: "Can't reach the server. Check your connection.",
  unknown: "Something went wrong. Please try again.",
};

/** Same counting as the server: Unicode code points, not UTF-16 units. */
export function countChars(text: string): number {
  return [...text].length;
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value || !/^\d+$/.test(value.trim())) return undefined;
  const seconds = Number(value);
  return seconds > 0 ? seconds : undefined;
}

const unknownFailure = (): ApiFailure => ({ ok: false, code: "unknown", message: FALLBACK_MESSAGES.unknown });

/** POSTs JSON to one of our routes. Every failure comes back with a message to show. */
async function post(
  path: string,
  password: string,
  payload: object,
  fetchImpl: typeof fetch,
): Promise<{ ok: true; body: Record<string, unknown> } | ApiFailure> {
  let response: Response;
  try {
    response = await fetchImpl(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-app-password": password },
      body: JSON.stringify(payload),
    });
  } catch {
    return { ok: false, code: "network", message: FALLBACK_MESSAGES.network };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  if (response.ok) return { ok: true, body: (body ?? {}) as Record<string, unknown> };

  const error = (body as { error?: { code?: unknown; message?: unknown } } | undefined)?.error;
  const serverCode = SERVER_CODES.find((c) => c === error?.code);
  let code: ApiErrorCode = serverCode ?? STATUS_FALLBACK[response.status] ?? "unknown";
  if (code === "translation_failed" && path !== "/api/translate") code = "assist_failed";
  const message =
    serverCode && typeof error?.message === "string" && error.message
      ? error.message
      : FALLBACK_MESSAGES[code];

  const retryAfterSeconds =
    code === "rate_limited" ? parseRetryAfter(response.headers.get("Retry-After")) : undefined;
  return {
    ok: false,
    code,
    message,
    ...(retryAfterSeconds !== undefined && { retryAfterSeconds }),
  };
}

/** The message to show, with the wait when there is one. */
export const failureText = (failure: ApiFailure): string =>
  failure.retryAfterSeconds ? `${failure.message} Try again in ${failure.retryAfterSeconds} s.` : failure.message;

export async function requestTranslation(
  request: TranslateRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<TranslateOutcome> {
  const note = request.contextNote?.trim() ? request.contextNote : undefined;
  const outcome = await post(
    "/api/translate",
    request.password,
    {
      sourceText: request.sourceText,
      ...(note !== undefined && { contextNote: note }),
      targetVariety: request.targetVariety,
      ...(request.direction === "zh-en" && { direction: request.direction }),
      ...(request.formality && { formality: request.formality }),
      ...(request.keepWords?.length && { keepWords: request.keepWords }),
      ...(request.translateWords?.length && { translateWords: request.translateWords }),
    },
    fetchImpl,
  );
  if (!outcome.ok) return outcome;
  const { translation, pinyin, costUsd, pinyinLater } = outcome.body;
  if (typeof translation !== "string" || translation === "") return unknownFailure();
  return {
    ok: true,
    translation,
    pinyin: validateSegments(translation, pinyin),
    costUsd: validCost(costUsd),
    pinyinLater: pinyinLater === true,
  };
}

export type ExplainOutcome = { ok: true; explanation: Explanation; costUsd: number | null } | ApiFailure;

/** POST /api/explain: what the Chinese means and when it is used (ADR-0016). */
export async function requestExplanation(
  password: string,
  input: ExplainInput,
  fetchImpl: typeof fetch = fetch,
): Promise<ExplainOutcome> {
  const outcome = await post("/api/explain", password, input, fetchImpl);
  if (!outcome.ok) return outcome;
  const explanation = parseExplanation(outcome.body);
  return explanation ? { ok: true, explanation, costUsd: validCost(outcome.body.costUsd) } : unknownFailure();
}

export type FindWordsOutcome = { ok: true; words: FoundWord[]; costUsd: number | null } | ApiFailure;

/** POST /api/find-words: Chinese words for an idea described in English (ADR-0016). */
export async function requestWords(
  password: string,
  input: FindWordsInput,
  fetchImpl: typeof fetch = fetch,
): Promise<FindWordsOutcome> {
  const outcome = await post("/api/find-words", password, input, fetchImpl);
  if (!outcome.ok) return outcome;
  const words = parseFoundWords(outcome.body);
  return words ? { ok: true, words, costUsd: validCost(outcome.body.costUsd) } : unknownFailure();
}

const validCost = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;

export type PinyinOutcome = { pinyin: Segment[] | null; costUsd: number | null };

/**
 * POST /api/pinyin for a long translation that came without pinyin. Never
 * fails: any problem just means no pinyin.
 */
export async function requestPinyin(
  password: string,
  text: string,
  fetchImpl: typeof fetch = fetch,
): Promise<PinyinOutcome> {
  try {
    const response = await fetchImpl("/api/pinyin", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-app-password": password },
      body: JSON.stringify({ text }),
    });
    if (!response.ok) return { pinyin: null, costUsd: null };
    const { pinyin, costUsd } = ((await response.json()) ?? {}) as Record<string, unknown>;
    return { pinyin: validateSegments(text, pinyin), costUsd: validCost(costUsd) };
  } catch {
    return { pinyin: null, costUsd: null };
  }
}

export type Balance = { currency: string; total: number; granted: number; toppedUp: number };

export type BalanceOutcome =
  | { ok: true; available: boolean; balances: Balance[] }
  | { ok: false; code: "wrong_password" | "unavailable" };

const isBalance = (b: unknown): b is Balance => {
  const v = b as Record<string, unknown> | null;
  return (
    typeof v?.currency === "string" &&
    [v.total, v.granted, v.toppedUp].every((n) => typeof n === "number" && Number.isFinite(n))
  );
};

/** GET /api/balance. Any failure other than a wrong password is just "unavailable". */
export async function requestBalance(
  password: string,
  fetchImpl: typeof fetch = fetch,
): Promise<BalanceOutcome> {
  try {
    const response = await fetchImpl("/api/balance", { headers: { "x-app-password": password } });
    if (response.status === 401) return { ok: false, code: "wrong_password" };
    if (!response.ok) return { ok: false, code: "unavailable" };
    const body = (await response.json()) as { available?: unknown; balances?: unknown };
    const balances = Array.isArray(body.balances) ? body.balances.filter(isBalance) : [];
    if (typeof body.available !== "boolean" || balances.length === 0) {
      return { ok: false, code: "unavailable" };
    }
    return { ok: true, available: body.available, balances };
  } catch {
    return { ok: false, code: "unavailable" };
  }
}

/** A balance: US$ to the cent. */
export function formatUsd(amount: number): string {
  return `US$${amount.toFixed(2)}`;
}

/** A cost: under a dollar it shows four decimals, so US$0.0127 isn't rounded to US$0.01. */
export function formatCost(amount: number): string {
  const digits = amount !== 0 && Math.abs(amount) < 1 ? 4 : 2;
  return `US$${amount.toFixed(digits)}`;
}
