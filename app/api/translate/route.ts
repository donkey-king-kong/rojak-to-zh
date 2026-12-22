import { createPasswordChecker } from "@/lib/api/password";
import { createRateLimiter } from "@/lib/api/rate-limiter";
import { createTranslateHandler } from "@/lib/api/translate-handler";
import { createChatClientFromEnv } from "@/lib/translation/config";
import { costUsd } from "@/lib/translation/pricing";
import { translate } from "@/lib/translation/translate";

// Leave room above the 90 s translation timeout so the 502 can be sent.
export const maxDuration = 120;

// Long text comes back without pinyin (about 10–20 s); short text with it is a few seconds.
const TIMEOUT_MS = 90_000;

// Module-level so the (best-effort, per-instance) counts survive across requests.
const rateLimiter = createRateLimiter({ perMinute: 10, perDay: 200 });

// Env is read inside these callbacks, per request, never at module load.
const handler = createTranslateHandler({
  translate: (input, { signal, withPinyin }) =>
    translate(input, { chat: createChatClientFromEnv(process.env), signal }, { withPinyin }),
  checkPassword: createPasswordChecker(() => process.env.APP_PASSWORD),
  price: (usage) => costUsd(process.env.LLM_MODEL ?? "", usage, new Date()),
  rateLimiter,
  now: () => Date.now(),
  log: (entry) => console.log(JSON.stringify(entry)),
  timeoutMs: TIMEOUT_MS,
});

export async function POST(request: Request) {
  return handler(request);
}
