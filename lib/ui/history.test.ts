// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addHistory, clearHistory, formatWhen, loadHistory, MAX_HISTORY, removeHistory } from "./history";

const entry = (sourceText: string, at = 1) => ({
  at,
  sourceText,
  contextNote: "",
  variety: "mainland" as const,
  text: "你好",
  pinyin: [{ text: "你好", pinyin: "nǐ hǎo" }],
  costUsd: 0.001,
});
const sources = () => loadHistory().map((e) => e.sourceText);

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("history", () => {
  it("keeps the newest first, with everything needed to reopen it", () => {
    addHistory(entry("one"));
    addHistory(entry("two"));
    expect(sources()).toEqual(["two", "one"]);
    expect(loadHistory()[0]).toMatchObject(entry("two"));
  });

  it("lets go of the oldest past the limit", () => {
    for (let i = 0; i <= MAX_HISTORY; i++) addHistory(entry(`t${i}`));
    expect(sources()).toHaveLength(MAX_HISTORY);
    expect(sources()).not.toContain("t0");
  });

  it("moves a repeated request to the top, but keeps another variety apart", () => {
    addHistory(entry("one"));
    addHistory(entry("two"));
    addHistory(entry("one"));
    expect(sources()).toEqual(["one", "two"]);
    addHistory({ ...entry("one"), variety: "sg-my" });
    expect(sources()).toEqual(["one", "one", "two"]);
  });

  it("removes one entry, or all of them", () => {
    addHistory(entry("one"));
    const [two] = addHistory(entry("two"));
    removeHistory(two.id);
    expect(sources()).toEqual(["one"]);
    clearHistory();
    expect(window.localStorage.getItem("rojak.history")).toBeNull();
  });

  it("ignores damaged data", () => {
    window.localStorage.setItem("rojak.history", "{oops");
    expect(loadHistory()).toEqual([]);
    window.localStorage.setItem("rojak.history", JSON.stringify([null, { id: "x" }, { id: "y", ...entry("ok"), pinyin: "bad" }]));
    expect(loadHistory()).toMatchObject([{ sourceText: "ok", pinyin: null }]);
  });

  it("drops the oldest when storage is full", () => {
    addHistory(entry("one"));
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (JSON.parse(value).length > 1) throw new DOMException("full", "QuotaExceededError");
      real.call(this, key, value);
    });
    expect(addHistory(entry("two")).map((e) => e.sourceText)).toEqual(["two"]);
    expect(sources()).toEqual(["two"]);
  });

  it("shows the time today and the date before that", () => {
    const now = new Date(2026, 11, 22, 18, 0);
    expect(formatWhen(new Date(2026, 11, 22, 9, 5).getTime(), now)).toBe("09:05");
    expect(formatWhen(new Date(2026, 11, 3).getTime(), now)).toBe("3 Dec");
    expect(formatWhen(new Date(2025, 11, 3).getTime(), now)).toBe("3 Dec 2025");
  });
});

describe("history formality", () => {
  it("keeps the register, and treats another register as another request", () => {
    addHistory(entry("one"));
    addHistory({ ...entry("one"), formality: "polite" });
    expect(loadHistory().map((e) => e.formality)).toEqual(["polite", undefined]);
  });
});
