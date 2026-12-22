# 9. Spend tracking from the provider balance and per-request token usage

Status: accepted (2026-12-22)

## Context

The owner wants to see how much DeepSeek credit is left and how much has been spent. DeepSeek offers `GET /user/balance` (total, granted and topped-up balance, per currency) with the same API key, but no API for spend history or for the monthly limit set in its console. Every chat completion reports its token usage (input cache hits and misses, output), and the price list is public, with off-peak hours at half price.

## Decision

- **Balance:** a new `GET /api/balance` reads `/user/balance` on the server with the existing key, behind the same password and its own rate limit. The key never reaches the browser. The header shows the balance left; tapping it shows the breakdown.
- **Cost per translation:** the chat client reports each call's usage; `translate()` adds up every call (retries included), and the endpoint prices it with `lib/translation/pricing.ts` at the time of the request and returns `costUsd`.
- **Spent:** the browser adds each `costUsd` to one number in `localStorage` (`rojak.spent`, with the date it started), resettable. It is a number, not content, so it stays within ADR-0007.

## Consequences

- Costs are estimates: prices are copied into code (dated, with the source URL) and must be updated when DeepSeek changes them. Chinese public holidays (off-peak) are priced at peak, so holiday costs are overstated, never understated.
- "Spent" covers only this device and only since the last reset; the DeepSeek console remains the exact record.
- A model without prices in the table returns `costUsd: null` and is simply not counted.
- One extra provider call (the balance) after each translation; it is cheap and does not use tokens.
