# 10. Recent translations, in the browser only

Status: accepted (2026-12-22). Amends ADR-0007.

## Context

The owner asked for history after v1. ADR-0007 left room for a browser-only version: the reason against history was the server (a database, private messages stored remotely), not the feature.

## Decision

- The browser keeps the 30 most recent translations in `localStorage` (`rojak.history`): source text, context note, target variety, translation, pinyin and cost. Reopening one makes no request.
- Repeating a request replaces its earlier entry. When storage is full, the oldest entries go first.
- The owner can delete one entry or all of them.
- The server still stores nothing and logs no text (ADR-0007 is otherwise unchanged).

## Consequences

- Anyone using the same browser profile can read the saved messages, even without the password. The list says it is saved in this browser.
- History does not sync between phone and laptop, and clearing site data removes it.
- History is never sent to the model: "context-aware" still means the source text plus the context note.
