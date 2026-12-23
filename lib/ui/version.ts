import type { Direction } from "../translation/direction";
import type { Formality } from "../translation/types";

// ADR-0015: both keys last only as long as the tab.
const RELOADED_KEY = "rojak.reloadedFor";
const DRAFT_KEY = "rojak.draft";
const TIMEOUT_MS = 3000;

/** The version the site serves now, or null when that can't be told. */
export async function requestVersion(fetchImpl: typeof fetch = fetch): Promise<string | null> {
  try {
    const response = await fetchImpl("/api/version", {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const { version } = ((await response.json()) ?? {}) as { version?: unknown };
    return typeof version === "string" && version !== "" ? version : null;
  } catch {
    return null;
  }
}

/**
 * True the first time this tab asks about `version`. If a reload still brings
 * the old page, or storage is blocked, the answer is no: that would loop.
 */
export function claimReload(version: string): boolean {
  try {
    if (window.sessionStorage.getItem(RELOADED_KEY) === version) return false;
    window.sessionStorage.setItem(RELOADED_KEY, version);
    return true;
  } catch {
    return false;
  }
}

/** What was typed, carried over a refresh. */
export type Draft = {
  sourceText: string;
  contextNote: string;
  corrected: Direction | null;
  formality?: Formality;
};

export function saveDraft(draft: Draft) {
  try {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage can be blocked; the refresh was asked for, so it goes ahead.
  }
}

export function loadDraft(): Draft | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(DRAFT_KEY) ?? "null") as Record<string, unknown> | null;
    if (typeof value?.sourceText !== "string" || typeof value.contextNote !== "string") return null;
    const { sourceText, contextNote, corrected, formality } = value;
    return {
      sourceText,
      contextNote,
      corrected: corrected === "en-zh" || corrected === "zh-en" ? corrected : null,
      ...((formality === "casual" || formality === "polite") && { formality }),
    };
  } catch {
    return null;
  }
}

export function clearDraft() {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing was stored.
  }
}
