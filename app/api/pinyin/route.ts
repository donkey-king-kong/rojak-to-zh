import { createPasswordChecker } from "@/lib/api/password";
import { createPinyinHandler } from "@/lib/api/pinyin-handler";
import { createRateLimiter } from "@/lib/api/rate-limiter";
import { createChatClientFromEnv } from "@/lib/translation/config";
import { addPinyin } from "@/lib/translation/pinyin-pass";
import { costUsd } from "@/lib/translation/pricing";

export const maxDuration = 60;

// Paragraphs run in parallel: a long translation takes about 10–20 s.
const TIMEOUT_MS = 45_000;

// One pinyin request follows each long translation, so the same limits.
const rateLimiter = createRateLimiter({ perMinute: 10, perDay: 200 });

// Env is read per request, never at module load.
const handler = createPinyinHandler({
  addPinyin: (text, { signal, onUsage }) =>
    addPinyin(text, { chat: createChatClientFromEnv(process.env), signal, onUsage }),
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
