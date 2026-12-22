/**
 * Runs every example in docs/examples.md through the real LLM and prints the
 * output beside the reference and the hard-check results. A report, not a gate:
 * it always exits 0 unless it cannot run at all. Costs money; never run in CI.
 *
 * Usage: npm run eval   (reads LLM_BASE_URL, LLM_API_KEY, LLM_MODEL from .env)
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createChatClientFromEnv, MissingConfigError } from "../lib/translation/config";
import { parseExamples, runChecks } from "../lib/translation/examples";
import { costUsd } from "../lib/translation/pricing";
import { translate } from "../lib/translation/translate";
import type { ChatClient } from "../lib/translation/types";

const TIMEOUT_MS = 90_000;

async function main() {
  let chat;
  try {
    // Same request settings as the translate endpoint (temperature, thinking off).
    chat = createChatClientFromEnv(process.env);
  } catch (error) {
    if (error instanceof MissingConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }

  const examples = parseExamples(
    readFileSync(join(process.cwd(), "docs/examples.md"), "utf8"),
  );
  let passedRows = 0;
  const failedRows: number[] = [];
  const latencies: number[] = [];
  let pinyinValid = 0;
  let costTotal = 0;

  // Keep the last raw reply, to tell pinyin the model left out from pinyin that failed validation.
  let lastReply = "";
  const recording: ChatClient = {
    async complete(messages, options) {
      lastReply = await chat.complete(messages, options);
      return lastReply;
    },
  };

  for (const example of examples) {
    let output = "";
    let failed: string[];
    let pinyin: "valid" | "invalid" | "missing" = "missing";
    let pinyinLine = "";
    lastReply = "";
    const started = performance.now();
    try {
      const { translation, segments, usage } = await translate(
        { sourceText: example.sourceText, targetVariety: example.variety },
        { chat: recording, signal: AbortSignal.timeout(TIMEOUT_MS) },
      );
      output = translation;
      if (usage) costTotal += costUsd(process.env.LLM_MODEL ?? "", usage, new Date()) ?? 0;
      if (segments) {
        pinyin = "valid";
        pinyinValid++;
        pinyinLine = segments.map((s) => s.pinyin ?? s.text.trim()).filter(Boolean).join(" ");
      } else if (lastReply.includes('"segments"')) {
        pinyin = "invalid";
        pinyinLine = lastReply;
      }
      failed = runChecks(output, example.checks)
        .filter((r) => !r.passed)
        .map((r) => r.check);
    } catch (error) {
      output = `[error: ${error instanceof Error ? error.message : "unknown"}]`;
      failed = ["translation-error"];
    }

    latencies.push(performance.now() - started);

    console.log(`#${example.id} [${example.variety}] ${failed.length ? "FAIL" : "ok"}`);
    console.log(`  source:    ${example.sourceText}`);
    console.log(`  output:    ${output}`);
    console.log(`  pinyin:    [${pinyin}] ${pinyinLine}`);
    console.log(`  reference: ${example.reference}`);
    if (failed.length) console.log(`  failed:    ${failed.join(", ")}`);
    console.log();

    if (failed.length) failedRows.push(example.id);
    else passedRows++;
  }

  console.log(`Summary: ${passedRows}/${examples.length} examples passed all hard checks.`);
  if (failedRows.length) console.log(`Failing rows: ${failedRows.join(", ")}`);
  const average = latencies.reduce((a, b) => a + b, 0) / latencies.length;
  console.log(`Average latency: ${(average / 1000).toFixed(2)} s per request (max ${(Math.max(...latencies) / 1000).toFixed(2)} s).`);
  console.log(`Pinyin valid: ${pinyinValid}/${examples.length}.`);
  console.log(`Cost of this run: US$${costTotal.toFixed(4)}.`);
  console.log("Hard checks do not judge naturalness; compare against the references by eye.");
}

main().catch(() => {
  // Never print the raw error: it must not risk echoing the key or text.
  console.error("Eval failed to run.");
  process.exit(1);
});
