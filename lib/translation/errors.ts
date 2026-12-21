/**
 * Thrown for any translation failure. Messages must never contain the API key,
 * the source text, the context note or a translation (ADR-0004, ADR-0007).
 */
export class TranslationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TranslationError";
  }
}
