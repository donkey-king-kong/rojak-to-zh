import { createAssistHandler, parseFindWordsBody } from "@/lib/api/assist-handler";
import { createPasswordChecker } from "@/lib/api/password";
import { createRateLimiter } from "@/lib/api/rate-limiter";
import { findWords } from "@/lib/translation/assist";
import { ASSIST_TEMPERATURE, createChatClientFromEnv } from "@/lib/translation/config";
import { costUsd } from "@/lib/translation/pricing";

export const maxDuration = 60;

// Env is read per request, never at module load.
const handler = createAssistHandler({
  parse: parseFindWordsBody,
  run: async (input, options) => ({
    words: await findWords(input, { chat: createChatClientFromEnv(process.env, { temperature: ASSIST_TEMPERATURE }), ...options }),
  }),
  checkPassword: createPasswordChecker(() => process.env.APP_PASSWORD),
  price: (usage) => costUsd(process.env.LLM_MODEL ?? "", usage, new Date()),
  rateLimiter: createRateLimiter({ perMinute: 10, perDay: 200 }),
  now: () => Date.now(),
  log: (entry) => console.log(JSON.stringify(entry)),
  timeoutMs: 45_000,
});

export async function POST(request: Request) {
  return handler(request);
}
