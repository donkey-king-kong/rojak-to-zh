import { useEffect, useRef, useState } from "react";
import { copyText } from "../lib/ui/clipboard";
import { formatWhen, type HistoryEntry } from "../lib/ui/history";
import { CheckIcon, CopyIcon, TrashIcon } from "./icons";

/** Rows shown before "Show all". */
const FIRST_ROWS = 5;
const COPIED_MS = 2000;

/** Recent translations on this device: tap one to reopen it. */
export function History({
  entries,
  busy,
  varietyLabel,
  onOpen,
  onRemove,
  onClear,
}: {
  entries: HistoryEntry[];
  /** A translation is running, so its result must not be replaced. */
  busy: boolean;
  varietyLabel(variety: HistoryEntry["variety"]): string | undefined;
  onOpen(entry: HistoryEntry): void;
  onRemove(id: string): void;
  onClear(): void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState<{ id: string; ok: boolean } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // "Copied" fades; a failure stays so it can be read.
  useEffect(() => {
    if (!copied?.ok) return;
    const timer = setTimeout(() => setCopied(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  if (entries.length === 0) return null;
  const rows = showAll ? entries : entries.slice(0, FIRST_ROWS);

  async function copy(entry: HistoryEntry) {
    setCopied({ id: entry.id, ok: await copyText(entry.text) });
  }

  function remove(id: string) {
    onRemove(id);
    // The button that had focus is gone; stay in the list.
    headingRef.current?.focus();
  }

  return (
    <section className="card history" aria-labelledby="history-title">
      <div className="pane-head">
        <h2 className="label" id="history-title" ref={headingRef} tabIndex={-1}>
          Recent translations
        </h2>
        <button
          type="button"
          className={`btn btn--quiet btn--small ${confirming ? "btn--danger" : ""}`}
          onClick={() => (confirming ? onClear() : setConfirming(true))}
          onBlur={() => setConfirming(false)}
        >
          {confirming ? `Delete all ${entries.length}?` : "Clear all"}
        </button>
      </div>
      <ul className="history-list">
        {rows.map((entry) => (
          <li key={entry.id} className="history-row">
            <button type="button" className="history-open" disabled={busy} onClick={() => onOpen(entry)}>
              <span className={entry.direction === "zh-en" ? "history-zh history-zh--en" : "history-zh"} lang={entry.direction === "zh-en" ? "en" : "zh-Hans"}>
                {entry.text}
              </span>
              <span className="history-source">{entry.sourceText}</span>
              <span className="history-meta">
                {formatWhen(entry.at)} · {entry.direction === "zh-en" ? "To English" : varietyLabel(entry.variety)}
                {entry.formality ? ` · ${entry.formality === "polite" ? "Polite" : "Casual"}` : ""}
              </span>
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Copy translation of ${entry.sourceText.slice(0, 40)}`}
              onClick={() => void copy(entry)}
            >
              {copied?.id === entry.id && copied.ok ? <CheckIcon /> : <CopyIcon />}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Delete ${entry.sourceText.slice(0, 40)}`}
              onClick={() => remove(entry.id)}
            >
              <TrashIcon />
            </button>
          </li>
        ))}
      </ul>
      <div className="history-foot">
        <p className="muted small">Saved in this browser only.</p>
        <span aria-live="polite" className="status">
          {copied ? (copied.ok ? "Copied" : "Couldn't copy. Open it and press and hold the text.") : ""}
        </span>
        {entries.length > FIRST_ROWS ? (
          <button
            type="button"
            className="btn btn--quiet btn--small"
            aria-expanded={showAll}
            onClick={() => setShowAll(!showAll)}
          >
            {showAll ? "Show fewer" : `Show all ${entries.length}`}
          </button>
        ) : null}
      </div>
    </section>
  );
}
