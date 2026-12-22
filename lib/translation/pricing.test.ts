import { describe, expect, it } from "vitest";
import { costUsd, isPeak } from "./pricing";

const usage = { inputCacheHit: 1_000_000, inputCacheMiss: 1_000_000, output: 1_000_000 };
// Tuesday 2026-12-22.
const peak = new Date("2026-12-22T02:30:00Z");
const offPeak = new Date("2026-12-22T12:00:00Z");

describe("isPeak", () => {
  it.each([
    ["2026-12-22T01:00:00Z", true],
    ["2026-12-22T03:59:59Z", true],
    ["2026-12-22T04:00:00Z", false],
    ["2026-12-22T06:00:00Z", true],
    ["2026-12-22T09:59:59Z", true],
    ["2026-12-22T10:00:00Z", false],
    ["2026-12-22T00:59:59Z", false],
    ["2026-12-26T02:00:00Z", false], // Saturday
    ["2026-12-27T07:00:00Z", false], // Sunday
  ])("%s → %s", (iso, expected) => {
    expect(isPeak(new Date(iso))).toBe(expected);
  });
});

describe("costUsd", () => {
  it("prices Flash at peak", () => {
    expect(costUsd("deepseek-flash", usage, peak)).toBeCloseTo(0.006 + 0.3 + 1.2, 10);
  });

  it("halves the price off-peak", () => {
    expect(costUsd("deepseek-flash", usage, offPeak)).toBeCloseTo((0.006 + 0.3 + 1.2) / 2, 10);
  });

  it("prices the retired Flash name like Flash and knows Pro", () => {
    expect(costUsd("deepseek-v4-flash", usage, peak)).toBe(costUsd("deepseek-flash", usage, peak));
    expect(costUsd("deepseek-v4-pro", usage, peak)).toBeCloseTo(0.044 + 1.32 + 3.96, 10);
  });

  it("returns null for a model it has no prices for", () => {
    expect(costUsd("some-other-model", usage, peak)).toBeNull();
  });

  it("prices a typical short translation in fractions of a cent", () => {
    const small = { inputCacheHit: 1800, inputCacheMiss: 100, output: 400 };
    const cost = costUsd("deepseek-flash", small, offPeak)!;
    expect(cost).toBeGreaterThan(0);
    expect(cost).toBeLessThan(0.001);
  });
});
