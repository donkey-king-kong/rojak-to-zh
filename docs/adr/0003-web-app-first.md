# 3. Ship a simple web app first

Status: accepted (2026-12-21), amended by ADR-0013 (Mac menu bar app)

## Context

The product could be a web app, a browser extension, a mobile app, or a chat bot. v1 needs to be quick to build (by Sonnet from docs/HANDOFF.md) and usable on phone and laptop without installing anything.

## Decision

v1 is a single-page web app: a text box for the source text, an optional context note box, a target variety picker (Mainland / Singapore/Malaysia), a Translate button, and the result with a copy button. The LLM call runs on a server-side endpoint, never in the browser (ADR-0002).

## Consequences

- Keep the translation logic (prompt + model call) in a module separate from the UI, so a browser extension, mobile app or bot can reuse it later.
- Other front ends are explicitly out of scope for v1.
