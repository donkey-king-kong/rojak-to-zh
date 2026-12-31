import { useEffect, useRef, useState, type FormEvent } from "react";
import type { TargetVariety } from "../lib/translation/types";
import { copyText } from "../lib/ui/clipboard";
import {
  countChars,
  failureText,
  formatCost,
  MAX_DESCRIPTION_CHARS,
  requestWords,
  type ApiFailure,
  type FindWordsOutcome,
} from "../lib/ui/translate-api";
import { AlertIcon, CheckIcon, CopyIcon } from "./icons";
import { WordEntry } from "./word-entry";

const COPIED_MS = 2000;

/** For an idea without a word: describe it, get Chinese words with how they are used (ADR-0016). */
export function FindWord({
  password,
  variety,
  onCost,
  onWrongPassword,
}: {
  password: string;
  variety: TargetVariety;
  onCost(usd: number | null): void;
  onWrongPassword(failure: ApiFailure): void;
}) {
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [outcome, setOutcome] = useState<FindWordsOutcome | null>(null);
  const [copied, setCopied] = useState<{ text: string; ok: boolean } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const over = countChars(description) - MAX_DESCRIPTION_CHARS;
  const canSearch = description.trim() !== "" && over <= 0 && !loading;

  // "Copied" fades; a failure stays so it can be read.
  useEffect(() => {
    if (!copied?.ok) return;
    const timer = setTimeout(() => setCopied(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function search(event: FormEvent) {
    event.preventDefault();
    if (!canSearch) return;
    setLoading(true);
    setOutcome(null);
    setCopied(null);
    const next = await requestWords(password, { description, targetVariety: variety });
    setLoading(false);
    if (next.ok) onCost(next.costUsd);
    else if (next.code === "wrong_password") return onWrongPassword(next);
    setOutcome(next);
  }

  async function copy(text: string) {
    setCopied({ text, ok: await copyText(text) });
  }

  return (
    <details
      className="card find"
      onToggle={(event) => {
        if (event.currentTarget.open) inputRef.current?.focus();
      }}
    >
      <summary className="fold-summary">
        <span className="label">Find a word</span>
        <span className="words-hint">Describe it when you don&apos;t know the Chinese</span>
      </summary>
      <div className="words-body">
        <form className="find-form" onSubmit={search}>
          <label className="label label--small" htmlFor="find">
            Describe what you&apos;re thinking of
          </label>
          <input
            id="find"
            ref={inputRef}
            className="input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. not wanting a good thing to end"
            aria-describedby="find-limit"
            aria-invalid={over > 0}
            autoComplete="off"
            enterKeyHint="search"
          />
          <button type="submit" className="btn btn--secondary" disabled={!canSearch} aria-busy={loading}>
            {loading ? "Finding words…" : "Find words"}
          </button>
          <p id="find-limit" className="limit limit--over" aria-live="polite">
            {over > 0 ? `${over} over the ${MAX_DESCRIPTION_CHARS}-character limit. Shorten it to search.` : ""}
          </p>
        </form>
        <div className="find-results" aria-live="polite" aria-busy={loading}>
          {loading ? (
            <div className="skeleton" aria-label="Finding words">
              <span />
              <span />
            </div>
          ) : null}
          {outcome?.ok === false ? (
            <p className="alert" role="alert">
              <AlertIcon />
              {failureText(outcome)}
            </p>
          ) : null}
          {outcome?.ok && outcome.words.length === 0 ? (
            <p className="muted">No word found. Try describing when you would say it, or how it feels.</p>
          ) : null}
          {outcome?.ok && outcome.words.length > 0 ? (
            <ul className="entries">
              {outcome.words.map((word, i) => (
                <WordEntry
                  key={i}
                  word={word}
                  action={
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Copy ${word.text}`}
                      title="Copy"
                      onClick={() => void copy(word.text)}
                    >
                      {copied?.ok && copied.text === word.text ? <CheckIcon /> : <CopyIcon />}
                    </button>
                  }
                >
                  {word.example ? (
                    <p className="entry-example">
                      <span lang="zh-Hans">{word.example.chinese}</span>
                      <span>{word.example.english}</span>
                    </p>
                  ) : null}
                </WordEntry>
              ))}
            </ul>
          ) : null}
        </div>
        {outcome?.ok && outcome.words.length > 0 ? (
          <div className="assist-foot">
            <p className="muted small">
              Written by AI, so it can be wrong.
              {outcome.costUsd !== null ? ` ${formatCost(outcome.costUsd)}` : null}
            </p>
            <span role="status" className="status">
              {copied ? (copied.ok ? "Copied" : "Couldn't copy. Press and hold the word to copy it.") : ""}
            </span>
          </div>
        ) : null}
      </div>
    </details>
  );
}
