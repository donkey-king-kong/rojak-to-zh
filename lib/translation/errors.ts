/**
 * Why a translation failed. A fixed set of codes, never free text, so it is
 * safe to log (ADR-0007) and useful for debugging a deploy.
 */
export type FailureReason =
  | "timeout"
  | "provider_unreachable"
  | `provider_status_${number}`
  | "bad_response"
  | "empty_output"
  | "unexpected";

/**
 * Thrown for any translation failure. Messages must never contain the API key,
 * the source text, the context note or a translation (ADR-0004, ADR-0007).
 */
export class TranslationError extends Error {
  constructor(
    message: string,
    readonly reason: FailureReason = "unexpected",
  ) {
    super(message);
    this.name = "TranslationError";
  }
}
