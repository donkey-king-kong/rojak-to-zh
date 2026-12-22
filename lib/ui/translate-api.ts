import { validateSegments } from "../translation/segments";
import type { Segment, TargetVariety } from "../translation/types";

export const MAX_SOURCE_CHARS = 2000;
export const MAX_NOTE_CHARS = 300;

export type ApiErrorCode =
  | "wrong_password"
  | "invalid_input"
  | "text_too_long"
  | "rate_limited"
  | "server_misconfigured"
  | "translation_failed"
  | "network"
  | "unknown";

export type TranslateRequest = {
  password: string;
  sourceText: string;
  contextNote?: string;
  targetVariety: TargetVariety;
};

export type TranslateOutcome =
  | { ok: true; translation: string; pinyin: Segment[] | null }
  | { ok: false; code: ApiErrorCode; message: string; retryAfterSeconds?: number };

const SERVER_CODES: readonly ApiErrorCode[] = [
  "wrong_password",
  "invalid_input",
  "text_too_long",
  "rate_limited",
  "server_misconfigured",
  "translation_failed",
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

export async function requestTranslation(
  request: TranslateRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<TranslateOutcome> {
  const note = request.contextNote?.trim() ? request.contextNote : undefined;
  let response: Response;
  try {
    response = await fetchImpl("/api/translate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-app-password": request.password,
      },
      body: JSON.stringify({
        sourceText: request.sourceText,
        ...(note !== undefined && { contextNote: note }),
        targetVariety: request.targetVariety,
      }),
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

  if (response.ok) {
    const { translation, pinyin } = (body ?? {}) as { translation?: unknown; pinyin?: unknown };
    if (typeof translation === "string" && translation !== "") {
      return { ok: true, translation, pinyin: validateSegments(translation, pinyin) };
    }
    return { ok: false, code: "unknown", message: FALLBACK_MESSAGES.unknown };
  }

  const error = (body as { error?: { code?: unknown; message?: unknown } } | undefined)?.error;
  const serverCode = SERVER_CODES.find((c) => c === error?.code);
  const code: ApiErrorCode = serverCode ?? STATUS_FALLBACK[response.status] ?? "unknown";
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
