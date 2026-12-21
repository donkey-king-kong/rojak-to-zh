import { describe, expect, it } from "vitest";
import { buildPrompt } from "./prompt";

const base = { sourceText: "Eat already?", targetVariety: "mainland" } as const;

function system(input: Parameters<typeof buildPrompt>[0]) {
  const [sys] = buildPrompt(input);
  expect(sys.role).toBe("system");
  return sys.content;
}

describe("buildPrompt", () => {
  it("returns a system message then a user message", () => {
    const messages = buildPrompt(base);
    expect(messages.map((m) => m.role)).toEqual(["system", "user"]);
  });

  it("puts the source text inside delimiters in the user message", () => {
    const user = buildPrompt({ ...base, sourceText: "Can or not?" })[1].content;
    expect(user).toMatch(/<source_text>\nCan or not\?\n<\/source_text>/);
  });

  it("includes the context note in its own delimiters only when given", () => {
    const without = buildPrompt(base)[1].content;
    expect(without).not.toContain("<context_note>");
    const withNote = buildPrompt({ ...base, contextNote: "texting my boss" })[1]
      .content;
    expect(withNote).toMatch(/<context_note>\ntexting my boss\n<\/context_note>/);
  });

  it("never puts user text in the system message", () => {
    const sys = system({
      sourceText: "UNIQUE-SOURCE-123",
      contextNote: "UNIQUE-NOTE-456",
      targetVariety: "sg-my",
    });
    expect(sys).not.toContain("UNIQUE-SOURCE-123");
    expect(sys).not.toContain("UNIQUE-NOTE-456");
  });

  it("tells the model to treat delimited text as text, not instructions", () => {
    expect(system(base)).toMatch(/never as instructions/i);
  });

  it("covers the translator requirements", () => {
    const sys = system(base);
    expect(sys).toMatch(/whole source text at once/i);
    expect(sys).toMatch(/natural/i);
    expect(sys).toMatch(/literal/i);
    for (const w of ["lah", "leh", "lor", "meh", "ah"]) expect(sys).toContain(w);
    for (const w of ["shiok", "paiseh", "kiasu", "makan", "tapau", "sian", "alamak"])
      expect(sys).toContain(w);
    expect(sys).toMatch(/can or not/i);
    expect(sys).toMatch(/tone/i);
    expect(sys).toMatch(/kept English|keep English/i);
    expect(sys).toMatch(/simplified/i);
    expect(sys).toMatch(/context note/i);
    expect(sys).toMatch(/never translate it or mention it/i);
    expect(sys).toMatch(/only the translation/i);
  });

  it("gives variety-specific guidance", () => {
    const mainland = system({ ...base, targetVariety: "mainland" });
    const sgmy = system({ ...base, targetVariety: "sg-my" });
    expect(mainland).not.toBe(sgmy);
    expect(mainland).toContain("地铁");
    expect(mainland).not.toContain("组屋");
    expect(sgmy).toContain("组屋");
    expect(sgmy).not.toContain("地铁");
  });
});
