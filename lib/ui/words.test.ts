// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { MAX_WORDS } from "../translation/words";
import { addWord, loadWords, removeWord, saveWords } from "./words";

const none = { keep: [], translate: [] };
beforeEach(() => window.localStorage.clear());

describe("word lists", () => {
  it("keeps a word under one rule only", () => {
    const kept = addWord(none, "keep", " Meeting ")!;
    expect(kept).toEqual({ keep: ["Meeting"], translate: [] });
    expect(addWord(kept, "translate", "meeting")).toEqual({ keep: [], translate: ["meeting"] });
    expect(removeWord(kept, "meeting")).toEqual(none);
  });

  it("refuses a word when the list is full", () => {
    const full = { keep: Array.from({ length: MAX_WORDS }, (_, i) => `w${i}`), translate: [] };
    expect(addWord(full, "keep", "one more")).toBeNull();
    expect(addWord(full, "keep", "W0")).not.toBeNull();
  });

  it("saves, loads, and ignores damaged data", () => {
    saveWords({ keep: ["app"], translate: ["deadline"] });
    expect(loadWords()).toEqual({ keep: ["app"], translate: ["deadline"] });
    saveWords(none);
    expect(window.localStorage.getItem("rojak.words")).toBeNull();
    for (const bad of ["{oops", "null", '{"keep":"x","translate":[1]}']) {
      window.localStorage.setItem("rojak.words", bad);
      expect(loadWords()).toEqual(none);
    }
  });
});
