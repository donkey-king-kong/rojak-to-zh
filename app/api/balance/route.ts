import { createBalanceHandler } from "@/lib/api/balance-handler";
import { createPasswordChecker } from "@/lib/api/password";
import { createRateLimiter } from "@/lib/api/rate-limiter";
import { fetchBalance } from "@/lib/translation/balance";
import { MissingConfigError } from "@/lib/translation/config";

const rateLimiter = createRateLimiter({ perMinute: 20, perDay: 500 });

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new MissingConfigError(name);
  return value;
}

// Env is read per request, never at module load.
const handler = createBalanceHandler({
  getBalance: async ({ signal }) =>
    fetchBalance({ baseUrl: required("LLM_BASE_URL"), apiKey: required("LLM_API_KEY"), signal }),
  checkPassword: createPasswordChecker(() => process.env.APP_PASSWORD),
  rateLimiter,
  now: () => Date.now(),
  log: (entry) => console.log(JSON.stringify(entry)),
  timeoutMs: 10_000,
});

export async function GET(request: Request) {
  return handler(request);
}
