/** One currency's balance, in that currency's units (DeepSeek reports strings). */
export type Balance = { currency: string; total: number; granted: number; toppedUp: number };

export type AccountBalance = {
  /** Whether the account has enough funds to make calls. */
  available: boolean;
  balances: Balance[];
};

export class BalanceError extends Error {
  constructor(readonly reason: "unreachable" | `status_${number}` | "bad_response") {
    super(`Could not read the provider balance (${reason}).`);
    this.name = "BalanceError";
  }
}

const amount = (value: unknown) => {
  const n = typeof value === "string" || typeof value === "number" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * Reads the account balance from DeepSeek's GET /user/balance
 * (https://api-docs.deepseek.com/api/get-user-balance) with the same API key as
 * translation. DeepSeek has no spend-history API; spend is priced per request
 * instead (lib/translation/pricing.ts).
 */
export async function fetchBalance(config: {
  baseUrl: string;
  apiKey: string;
  fetch?: typeof fetch;
  signal?: AbortSignal;
}): Promise<AccountBalance> {
  const url = `${config.baseUrl.replace(/\/+$/, "")}/user/balance`;
  let response: Response;
  try {
    response = await (config.fetch ?? fetch)(url, {
      headers: { Authorization: `Bearer ${config.apiKey}`, Accept: "application/json" },
      signal: config.signal,
    });
  } catch {
    // Deliberately drop the original error: it could echo request details.
    throw new BalanceError("unreachable");
  }
  if (!response.ok) throw new BalanceError(`status_${response.status}`);

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new BalanceError("bad_response");
  }
  const { is_available, balance_infos } = (body ?? {}) as Record<string, unknown>;
  if (typeof is_available !== "boolean" || !Array.isArray(balance_infos)) {
    throw new BalanceError("bad_response");
  }
  const balances: Balance[] = [];
  for (const info of balance_infos as Record<string, unknown>[]) {
    const total = amount(info?.total_balance);
    const granted = amount(info?.granted_balance);
    const toppedUp = amount(info?.topped_up_balance);
    if (typeof info?.currency !== "string" || total === null || granted === null || toppedUp === null) {
      throw new BalanceError("bad_response");
    }
    balances.push({ currency: info.currency, total, granted, toppedUp });
  }
  return { available: is_available, balances };
}
