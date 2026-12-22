import type { TargetVariety } from "../translation/types";

// ADR-0007: the only things kept in the browser are the password, three
// preferences (the last target variety, whether pinyin is shown, the colour
// theme), one number (the US$ spent on translations from this device) and the
// recent translations (history.ts, ADR-0010) and the word lists (words.ts,
// ADR-0011).
const PASSWORD_KEY = "rojak.password";
const VARIETY_KEY = "rojak.variety";
const SHOW_PINYIN_KEY = "rojak.showPinyin";
/** Read before first paint by the inline script in app/layout.tsx; keep in step. */
export const THEME_KEY = "rojak.theme";
const SPENT_KEY = "rojak.spent";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked (private mode); the app still works for this visit.
  }
}

export const loadPassword = () => read(PASSWORD_KEY);
export const savePassword = (password: string) => write(PASSWORD_KEY, password);
export const clearPassword = () => write(PASSWORD_KEY, null);

export function loadVariety(): TargetVariety {
  return read(VARIETY_KEY) === "sg-my" ? "sg-my" : "mainland";
}
export const saveVariety = (variety: TargetVariety) => write(VARIETY_KEY, variety);

/** Pinyin is shown unless it has been switched off. */
export const loadShowPinyin = () => read(SHOW_PINYIN_KEY) !== "off";
export const saveShowPinyin = (show: boolean) => write(SHOW_PINYIN_KEY, show ? null : "off");

export type Theme = "light" | "dark";

/** The theme chosen with the toggle, or null to follow the device setting. */
export function loadTheme(): Theme | null {
  const value = read(THEME_KEY);
  return value === "light" || value === "dark" ? value : null;
}
export const saveTheme = (theme: Theme) => write(THEME_KEY, theme);

/** US$ spent on translations from this device, and since when (YYYY-MM-DD). */
export type Spent = { usd: number; since: string };

export function loadSpent(): Spent | null {
  try {
    const value = JSON.parse(read(SPENT_KEY) ?? "null") as Partial<Spent> | null;
    return typeof value?.usd === "number" && Number.isFinite(value.usd) && typeof value.since === "string"
      ? { usd: value.usd, since: value.since }
      : null;
  } catch {
    return null;
  }
}

/** Adds `usd` to the running total, starting it on `today` if there is none. */
export function addSpent(usd: number, today: string): Spent {
  const current = loadSpent() ?? { usd: 0, since: today };
  const next = { usd: current.usd + usd, since: current.since };
  write(SPENT_KEY, JSON.stringify(next));
  return next;
}

export const resetSpent = () => write(SPENT_KEY, null);
