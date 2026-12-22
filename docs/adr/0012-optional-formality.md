# 12. An optional formality choice

Status: accepted (2026-12-22)

## Context

v1 always matched the tone of the source text, with the context note as the only way to steer it. The owner asked for a direct control: a casual draft sometimes goes to a boss, and a stiff one to a friend.

## Decision

- A "Tone" control with three choices: **Match text** (the default, as in v1), **Casual** and **Polite**.
- Casual and Polite add a register section to the system prompt that replaces the tone rule, including its rule about 您. Match text adds nothing, so its prompt is the same as before and the example set still covers it.
- The choice belongs to the message. It lasts for the visit and is saved with a recent translation, but the app always starts at Match text, so a forgotten Polite never colours the next day's chats.
- `POST /api/translate` takes an optional `formality`: `casual` or `polite`.

## Consequences

- An explicit choice wins over the context note when the two disagree.
- `npm run eval` does not cover Casual and Polite; check them by eye when their instructions change.
