import type { Direction } from "../translation/direction";
import { validateSegments } from "../translation/segments";
import { isFormality, type Formality, type Segment, type TargetVariety } from "../translation/types";

// ADR-0010: recent translations stay in this browser only, never on the server.
const HISTORY_KEY = "rojak.history";
export const MAX_HISTORY = 30;

export type HistoryEntry = {
  id: string;
  /** Milliseconds since the epoch. */
  at: number;
  sourceText: string;
  contextNote: string;
  /** Absent means English to Chinese. */
  direction?: Direction;
  variety: TargetVariety;
  /** Absent when the tone matched the source text. */
  formality?: Formality;
  text: string;
  pinyin: Segment[] | null;
  costUsd: number | null;
};

function parseEntry(value: unknown): HistoryEntry | null {
  const v = value as Record<string, unknown> | null;
  if (
    typeof v?.id !== "string" ||
    typeof v.at !== "number" ||
    !Number.isFinite(v.at) ||
    typeof v.sourceText !== "string" ||
    typeof v.contextNote !== "string" ||
    typeof v.text !== "string" ||
    (v.variety !== "mainland" && v.variety !== "sg-my")
  ) {
    return null;
  }
  return {
    id: v.id,
    at: v.at,
    sourceText: v.sourceText,
    contextNote: v.contextNote,
    ...(v.direction === "zh-en" && { direction: v.direction }),
    variety: v.variety,
    ...(isFormality(v.formality) && { formality: v.formality }),
    text: v.text,
    pinyin: validateSegments(v.text, v.pinyin),
    costUsd: typeof v.costUsd === "number" && Number.isFinite(v.costUsd) ? v.costUsd : null,
  };
}

/** Newest first. Anything unreadable is dropped. */
export function loadHistory(): HistoryEntry[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(HISTORY_KEY) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.map(parseEntry).filter((e): e is HistoryEntry => e !== null);
  } catch {
    return [];
  }
}

/** Saves as many of the newest entries as fit, and returns what was kept. */
function save(entries: HistoryEntry[]): HistoryEntry[] {
  let kept = entries;
  try {
    // Remove first: if nothing fits, old text must not outlive a delete.
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    return kept; // Storage is blocked: the list lasts for this visit.
  }
  while (kept.length > 0) {
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(kept));
      return kept;
    } catch {
      kept = kept.slice(0, -1); // Full: let go of the oldest.
    }
  }
  return kept;
}

const sameRequest = (a: Omit<HistoryEntry, "id">, b: HistoryEntry) =>
  a.sourceText === b.sourceText &&
  a.contextNote === b.contextNote &&
  (a.direction ?? "en-zh") === (b.direction ?? "en-zh") &&
  a.variety === b.variety &&
  a.formality === b.formality;

/** Adds a translation at the top. Repeating a request replaces its earlier entry. */
export function addHistory(entry: Omit<HistoryEntry, "id">): HistoryEntry[] {
  const id = `${entry.at}-${Math.random().toString(36).slice(2, 8)}`;
  const others = loadHistory().filter((e) => !sameRequest(entry, e));
  return save([{ id, ...entry }, ...others].slice(0, MAX_HISTORY));
}

export const removeHistory = (id: string) => save(loadHistory().filter((e) => e.id !== id));
export const clearHistory = () => save([]);

/** The time for today's entries, the date for older ones. */
export function formatWhen(at: number, now: Date = new Date()): string {
  const date = new Date(at);
  return date.toDateString() === now.toDateString()
    ? date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
      });
}
