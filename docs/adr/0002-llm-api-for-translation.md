# 2. Translate with an LLM through its API

Status: accepted (2026-12-21)

## Context

The input is often Rojak English (particles, loanwords, local grammar), and the output must be natural Chinese in a chosen target variety with natural code-mixing (ADR-0001). Traditional machine-translation services (e.g. Google Translate) tend to translate literally and handle Singlish poorly, which is the problem this product exists to solve. Offline or local models were not required.

## Decision

Translation is done by sending the source text and the target variety to a hosted large language model through its API. The provider is DeepSeek (see ADR-0006). The app's job is the instructions, input handling and UI around that call.

## Consequences

- Quality depends mainly on the instructions (prompt) given to the model, so they are a first-class, tested part of the codebase.
- Needs an API key kept server-side and never exposed to the browser.
- Each translation costs money and takes a few seconds; usage limits may be needed.
- Requires an internet connection.
