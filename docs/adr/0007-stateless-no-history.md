# 7. Stateless: no translation history in v1

Status: accepted (2026-12-21), amended by ADR-0010 (browser-only recent translations)

## Context

For a single user, saved history adds little: re-translating is cheap, and good translations can be added to docs/examples.md by hand. Storing text would need a database and would keep possibly private messages on a server. What does matter is context, so the model can tell what an ambiguous message means; that is handled by translating the whole source text at once plus the optional context note, not by history.

## Decision

The server stores nothing. Each translate request carries the source text, the target variety and the optional context note, and is forgotten once the response is sent. No database. Logs must not record source text or translations.

## Consequences

- No database to build, secure or pay for.
- "Context-aware" in v1 means passage-level context plus the context note, not memory of earlier translations.
- Browser-only recent history (localStorage) can be added later without touching the server.
