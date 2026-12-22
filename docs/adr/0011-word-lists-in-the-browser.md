# 11. Word lists, kept in the browser

Status: accepted (2026-12-22). Amends ADR-0001.

## Context

ADR-0001 left it to the translator to decide which English words to keep, and deferred user word lists because they need storage. The owner asked for them after v1.

## Decision

- Two lists: words to keep in English and words to always translate. A word is in one list at most. Up to 50 words each, 40 characters per word.
- The browser keeps them in `localStorage` (`rojak.words`) and sends them with each translate request. The server stores nothing (ADR-0007).
- The prompt mentions a list only when the source text uses one of its words, in any case and with any ending. Otherwise the request is identical to one without lists, so the example set still describes the default behaviour.
- The lists override the target variety's guidance on kept English. The owner's words go in the user message inside their own tags, never in the system prompt.

## Consequences

- The lists apply to both target varieties and do not sync between devices.
- A word matches at its start only: "ok" does not match "book", but "app" matches "apply". The model then sees a word it has no use for, which is harmless.
