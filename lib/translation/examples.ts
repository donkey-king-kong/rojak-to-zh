import type { TargetVariety } from "./types";

export type Example = {
  id: number;
  sourceText: string;
  variety: TargetVariety;
  tone: string;
  reference: string;
  checks: string[];
};

export type CheckResult = { check: string; passed: boolean };

const VARIETY_BY_CODE: Record<string, TargetVariety> = {
  M: "mainland",
  S: "sg-my",
};

export function parseExamples(markdown: string): Example[] {
  const examples: Example[] = [];
  for (const line of markdown.split("\n")) {
    if (!line.trimStart().startsWith("|")) continue;
    const cells = line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((c) => c.trim());
    if (cells.length < 6 || !/^\d+$/.test(cells[0])) continue;
    const [id, sourceText, varietyCode, tone, reference, checks] = cells;
    const variety = VARIETY_BY_CODE[varietyCode];
    if (!variety) {
      throw new Error(`Example ${id}: unknown variety "${varietyCode}"`);
    }
    examples.push({
      id: Number(id),
      sourceText,
      variety,
      tone,
      reference,
      checks: checks.split(",").map((c) => c.trim()).filter(Boolean),
    });
  }
  return examples;
}

const HAN = /\p{Script=Han}/gu;
const LATIN_RUN = /[A-Za-z]+/g;
const PARTICLES = ["lah", "leh", "lor", "meh", "ah"];
const POLITE_FORMS = ["您", "麻烦", "请"];
const ZH_MIN_RATIO = 0.6;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole Latin word, case-insensitive; Chinese characters count as boundaries. */
function hasWord(output: string, word: string): boolean {
  return new RegExp(`(?<![A-Za-z])${escapeRegExp(word)}(?![A-Za-z])`, "i").test(
    output,
  );
}

function checkOne(output: string, check: string): boolean {
  if (check === "zh") {
    const han = output.match(HAN)?.length ?? 0;
    const words = output.match(LATIN_RUN)?.length ?? 0;
    return han + words > 0 && han / (han + words) >= ZH_MIN_RATIO;
  }
  if (check === "no-particle") {
    return !PARTICLES.some((p) => hasWord(output, p));
  }
  if (check === "polite") {
    return POLITE_FORMS.some((p) => output.includes(p));
  }
  if (check.startsWith("keep:")) return hasWord(output, check.slice(5));
  if (check.startsWith("no-keep:")) return !hasWord(output, check.slice(8));
  throw new Error(`Unknown check "${check}"`);
}

export function runChecks(output: string, checks: string[]): CheckResult[] {
  return checks.map((check) => ({ check, passed: checkOne(output, check) }));
}
