export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

export type RateLimiter = {
  /** Records one request for `key` if allowed. Rejected requests are not counted. */
  check(key: string, now: number): RateLimitResult;
};

type Window = { start: number; count: number };
type Entry = { minute: Window; day: Window };

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SWEEP_THRESHOLD = 5_000;

/**
 * Best-effort in-memory fixed-window limiter. Serverless instances don't share
 * memory, so this is only a speed bump; the provider spend cap is the real
 * backstop (ADR-0004, ADR-0005).
 */
export function createRateLimiter(limits: {
  perMinute: number;
  perDay: number;
}): RateLimiter {
  const entries = new Map<string, Entry>();

  function sweep(now: number) {
    for (const [key, entry] of entries) {
      if (now - entry.day.start >= DAY_MS) entries.delete(key);
    }
  }

  function current(window: Window, length: number, now: number): Window {
    return now - window.start >= length ? { start: now, count: 0 } : window;
  }

  return {
    check(key, now) {
      if (entries.size > SWEEP_THRESHOLD) sweep(now);
      const existing = entries.get(key);
      const minute = current(existing?.minute ?? { start: now, count: 0 }, MINUTE_MS, now);
      const day = current(existing?.day ?? { start: now, count: 0 }, DAY_MS, now);

      const waits: number[] = [];
      if (minute.count >= limits.perMinute) waits.push(minute.start + MINUTE_MS - now);
      if (day.count >= limits.perDay) waits.push(day.start + DAY_MS - now);
      if (waits.length > 0) {
        entries.set(key, { minute, day });
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil(Math.max(...waits) / 1000)),
        };
      }

      entries.set(key, {
        minute: { start: minute.start, count: minute.count + 1 },
        day: { start: day.start, count: day.count + 1 },
      });
      return { allowed: true };
    },
  };
}
