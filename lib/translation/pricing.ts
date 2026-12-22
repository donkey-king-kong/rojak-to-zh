import type { Usage } from "./types";

/** USD per 1M tokens at peak; off-peak is half. https://api-docs.deepseek.com/quick_start/pricing (2026-12-22). */
type Prices = { inputCacheHit: number; inputCacheMiss: number; output: number };

const PEAK_PRICES: Record<string, Prices> = {
  "deepseek-flash": { inputCacheHit: 0.006, inputCacheMiss: 0.3, output: 1.2 },
  // Retired name, still accepted and billed at the Flash price.
  "deepseek-v4-flash": { inputCacheHit: 0.006, inputCacheMiss: 0.3, output: 1.2 },
  "deepseek-v4-pro": { inputCacheHit: 0.044, inputCacheMiss: 1.32, output: 3.96 },
};

/**
 * DeepSeek peak hours: 01:00–04:00 and 06:00–10:00 UTC, Monday to Friday.
 * Chinese public holidays are off-peak too; they are not modelled, so a holiday
 * cost shows at the peak price (an overestimate, never an underestimate).
 */
export function isPeak(at: Date): boolean {
  const day = at.getUTCDay();
  if (day === 0 || day === 6) return false;
  const hour = at.getUTCHours();
  return (hour >= 1 && hour < 4) || (hour >= 6 && hour < 10);
}

/** The cost in USD of `usage` on `model` at time `at`, or null for an unknown model. */
export function costUsd(model: string, usage: Usage, at: Date): number | null {
  const prices = PEAK_PRICES[model.trim().toLowerCase()];
  if (!prices) return null;
  const factor = isPeak(at) ? 1 : 0.5;
  const total =
    usage.inputCacheHit * prices.inputCacheHit +
    usage.inputCacheMiss * prices.inputCacheMiss +
    usage.output * prices.output;
  return (total * factor) / 1_000_000;
}
