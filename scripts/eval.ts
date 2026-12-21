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
import { translate } from "../lib/translation/translate";

const TIMEOUT_MS = 30_000;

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

  for (const example of examples) {
    let output = "";
    let failed: string[];
    try {
      output = await translate(
        { sourceText: example.sourceText, targetVariety: example.variety },
        { chat, signal: AbortSignal.timeout(TIMEOUT_MS) },
      );
      failed = runChecks(output, example.checks)
        .filter((r) => !r.passed)
        .map((r) => r.check);
    } catch (error) {
      output = `[error: ${error instanceof Error ? error.message : "unknown"}]`;
      failed = ["translation-error"];
    }

    console.log(`#${example.id} [${example.variety}] ${failed.length ? "FAIL" : "ok"}`);
    console.log(`  source:    ${example.sourceText}`);
    console.log(`  output:    ${output}`);
    console.log(`  reference: ${example.reference}`);
    if (failed.length) console.log(`  failed:    ${failed.join(", ")}`);
    console.log();

    if (failed.length) failedRows.push(example.id);
    else passedRows++;
  }

  console.log(`Summary: ${passedRows}/${examples.length} examples passed all hard checks.`);
  if (failedRows.length) console.log(`Failing rows: ${failedRows.join(", ")}`);
  console.log("Hard checks do not judge naturalness; compare against the references by eye.");
}

main().catch(() => {
  // Never print the raw error: it must not risk echoing the key or text.
  console.error("Eval failed to run.");
  process.exit(1);
});
