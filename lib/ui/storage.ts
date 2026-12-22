import type { TargetVariety } from "../translation/types";

// ADR-0007: the only things kept in the browser are the password and three
// preferences: the last target variety, whether pinyin is shown and the colour
// theme. Never the source text, context note, translation or pinyin.
const PASSWORD_KEY = "rojak.password";
const VARIETY_KEY = "rojak.variety";
const SHOW_PINYIN_KEY = "rojak.showPinyin";
/** Read before first paint by the inline script in app/layout.tsx; keep in step. */
export const THEME_KEY = "rojak.theme";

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
