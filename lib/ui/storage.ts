import type { TargetVariety } from "../translation/types";

// ADR-0007: the only things kept in the browser are the password and the last
// target variety. Never the source text, context note or translation.
const PASSWORD_KEY = "rojak.password";
const VARIETY_KEY = "rojak.variety";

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
