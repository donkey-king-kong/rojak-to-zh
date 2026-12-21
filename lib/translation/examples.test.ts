import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseExamples, runChecks } from "./examples";
import { buildSystemPrompt } from "./prompt";

const MARKDOWN = `# Title

| # | Source text | Var | Tone | Reference translation | Checks |
|---|---|---|---|---|---|
| 1 | Eat already? | M | casual | 你吃了吗？ | zh |
| 2 | Hello there, Mr Tan. | S | polite | 陈先生您好。 | zh, polite, keep:Tan |

Some trailing text.`;

describe("parseExamples", () => {
  it("reads table rows into examples", () => {
    expect(parseExamples(MARKDOWN)).toEqual([
      {
        id: 1,
        sourceText: "Eat already?",
        variety: "mainland",
        tone: "casual",
        reference: "你吃了吗？",
        checks: ["zh"],
      },
      {
        id: 2,
        sourceText: "Hello there, Mr Tan.",
        variety: "sg-my",
        tone: "polite",
        reference: "陈先生您好。",
        checks: ["zh", "polite", "keep:Tan"],
      },
    ]);
  });

  it("rejects an unknown variety code", () => {
    const bad = MARKDOWN.replace("| M |", "| X |");
    expect(() => parseExamples(bad)).toThrow(/variety/i);
  });
});

function result(output: string, check: string) {
  return runChecks(output, [check])[0];
}

describe("runChecks", () => {
  it("returns one named pass/fail result per check", () => {
    expect(runChecks("你好", ["zh", "polite"])).toEqual([
      { check: "zh", passed: true },
      { check: "polite", passed: false },
    ]);
  });

  describe("zh", () => {
    it("passes mixed Chinese and kept English", () => {
      expect(result("三点有meeting，之后我就free了", "zh").passed).toBe(true);
    });
    it("fails mostly-English output", () => {
      expect(result("Can tapau 吗", "zh").passed).toBe(false);
      expect(result("Sorry I will be late", "zh").passed).toBe(false);
    });
    it("fails empty output", () => {
      expect(result("", "zh").passed).toBe(false);
    });
    it("counts each Latin run as one word, at the 0.6 boundary", () => {
      // 3 Han / (3 Han + 2 words) = 0.6 passes; 2 / 4 = 0.5 fails.
      expect(result("我们有a b了", "zh").passed).toBe(true);
      expect(result("我们 a b", "zh").passed).toBe(false);
    });
  });

  describe("no-particle", () => {
    it.each(["Wah lah", "so good LEH", "ok lor.", "Meh?", "是啊 ah"])(
      "fails on standalone particle: %s",
      (output) => expect(result(output, "no-particle").passed).toBe(false),
    );
    it("fails when the particle sits next to Chinese", () => {
      expect(result("好吃lah", "no-particle").passed).toBe(false);
    });
    it("passes when none appear, including inside other words", () => {
      expect(result("这是Ahmad的 app，在Lahore", "no-particle").passed).toBe(true);
    });
  });

  describe("keep / no-keep", () => {
    it("matches whole words case-insensitively", () => {
      expect(result("我们在做一个 App", "keep:app").passed).toBe(true);
      expect(result("我们在做一个 App", "no-keep:app").passed).toBe(false);
    });
    it("does not match inside a longer Latin word", () => {
      expect(result("这个application很好", "keep:app").passed).toBe(false);
      expect(result("这个application很好", "no-keep:app").passed).toBe(true);
    });
    it("matches next to Chinese characters", () => {
      expect(result("三点有meeting了", "keep:meeting").passed).toBe(true);
    });
  });

  describe("polite", () => {
    it.each(["您好", "麻烦你了", "请坐"])("passes with %s", (o) =>
      expect(result(o, "polite").passed).toBe(true),
    );
    it("fails without a polite form", () => {
      expect(result("你好", "polite").passed).toBe(false);
    });
  });

  it("throws on an unknown check code", () => {
    expect(() => runChecks("好", ["mystery"])).toThrow(/mystery/);
  });
});

describe("docs/examples.md", () => {
  const markdown = readFileSync(join(process.cwd(), "docs/examples.md"), "utf8");
  const examples = parseExamples(markdown);

  it("parses every row of the table", () => {
    expect(examples.length).toBeGreaterThanOrEqual(29);
    expect(examples.map((e) => e.id)).toEqual(examples.map((_, i) => i + 1));
  });

  it.each(examples.map((e) => [e.id, e] as const))(
    "reference translation %i passes its own checks",
    (_id, example) => {
      const failed = runChecks(example.reference, example.checks).filter(
        (r) => !r.passed,
      );
      expect(failed).toEqual([]);
    },
  );

  it("is not copied into the translator instructions", () => {
    for (const variety of ["mainland", "sg-my"] as const) {
      const system = buildSystemPrompt(variety);
      for (const e of examples) {
        expect(system).not.toContain(e.sourceText);
        expect(system).not.toContain(e.reference);
      }
    }
  });
});
