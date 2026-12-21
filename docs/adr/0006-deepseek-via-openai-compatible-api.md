# 6. DeepSeek through an OpenAI-compatible API

Status: accepted (2026-12-21)

## Context

The owner already has a DeepSeek API key. DeepSeek models are strong at Chinese and cheap. DeepSeek's API follows the OpenAI chat-completions format, as do many other providers, so one client can talk to several of them.

## Decision

- Use DeepSeek's general **chat (non-reasoning) model** for translation, not the reasoning model. Translation of short texts gains little from step-by-step reasoning, while the reasoning model is slower and costs more per request. Revisit only if the example set (docs/examples.md) shows the chat model failing on hard cases.
- Call it through an OpenAI-compatible client configured by three environment variables:
  - `LLM_BASE_URL`: DeepSeek's API base URL
  - `LLM_API_KEY`: the secret key (ADR-0004)
  - `LLM_MODEL`: the model ID
- The exact current model ID, base URL and pricing must be checked against DeepSeek's official API docs at build time; don't trust IDs written from memory.

## Consequences

- Switching provider or model (another DeepSeek model, Claude, GPT, etc.) is a settings change plus a check against the example set, not a code change.
- DeepSeek processes requests on servers in China. Fine for personal use, but don't send text you wouldn't want stored by a third party.

## Addendum (2026-12-21): thinking must be disabled

Checked against DeepSeek's docs at build time: the base URL is `https://api.deepseek.com` and the model is `deepseek-flash`. Its thinking mode is **on by default**, and temperature has no effect while it is on. To get the chat (non-reasoning) behaviour this ADR chose, every request sends `thinking: { type: "disabled" }` and temperature 1.3 (DeepSeek's recommendation for translation). Both are set in one place in the translation module's config, so the eval script and the translate endpoint cannot drift apart. If `LLM_MODEL` changes to another provider, revisit these two settings.
