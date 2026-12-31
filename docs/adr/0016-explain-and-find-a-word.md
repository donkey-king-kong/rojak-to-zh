# 16. Explain a translation, and find a word

Status: accepted (2026-12-31). Amends the "translation only" output rule.

## Context

The owner can send or read a translation without understanding how the Chinese is used. Sometimes they also have an idea in mind but no word for it, which a translator can't help with.

## Decision

- **Explain** sends the Chinese, its English and the context note to `POST /api/explain`. The reply holds the meaning, the usage, other possible meanings and the words worth knowing.
- **Find a word** sends a description (up to 300 characters) and the target variety to `POST /api/find-words`. The reply holds the words that fit, best first.
- Both are separate requests, made only on a click. The translation itself stays fast and free of notes.
- Both use the same model, password and rate limits as translating, and their cost counts towards the spend on this device.
- They run at temperature 0.3. At the translator's 1.3 the English sometimes came out garbled.
- Replies are checked: a listed word that isn't in the Chinese is dropped, and so is pinyin that doesn't fit its word.

## Consequences

- The meanings themselves can't be checked, so the page says that AI wrote them.
- Nothing is saved: reopening a recent translation and explaining it again is a new request.
- `npm run eval` doesn't cover these prompts. Check them by eye when they change.
