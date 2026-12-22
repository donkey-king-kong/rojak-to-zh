import { useRef, useState, type FormEvent } from "react";
import { cleanWord, MAX_WORD_CHARS, MAX_WORDS } from "../lib/translation/words";
import { addWord, removeWord, type WordLists, type WordRule } from "../lib/ui/words";
import { CloseIcon } from "./icons";

const RULES: { value: WordRule; label: string }[] = [
  { value: "keep", label: "Keep in English" },
  { value: "translate", label: "Always translate" },
];

/** The owner's words, folded away until needed: which stay English, which never do. */
export function Words({ lists, onChange }: { lists: WordLists; onChange(next: WordLists): void }) {
  const [word, setWord] = useState("");
  const [rule, setRule] = useState<WordRule>("keep");
  const [full, setFull] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const total = lists.keep.length + lists.translate.length;

  function add(event: FormEvent) {
    event.preventDefault();
    if (cleanWord(word) === "") return;
    const next = addWord(lists, rule, word);
    setFull(next === null);
    if (!next) return;
    onChange(next);
    setWord("");
    inputRef.current?.focus();
  }

  function remove(removed: string) {
    setFull(false);
    onChange(removeWord(lists, removed));
    // The button that had focus is gone; stay in the panel.
    inputRef.current?.focus();
  }

  return (
    <details className="card words">
      <summary className="words-summary">
        <span className="label">
          Your words
          {total > 0 ? <span className="badge">{total}</span> : null}
        </span>
        <span className="words-hint">Choose which words stay in English</span>
      </summary>
      <div className="words-body">
        <form className="words-form" onSubmit={add}>
          <label className="sr-only" htmlFor="word">
            English word or phrase
          </label>
          <input
            id="word"
            ref={inputRef}
            className="input"
            value={word}
            onChange={(e) => setWord(e.target.value)}
            maxLength={MAX_WORD_CHARS}
            placeholder="e.g. meeting"
            autoComplete="off"
            autoCapitalize="none"
          />
          <fieldset className="segmented">
            <legend className="sr-only">What to do with it</legend>
            {RULES.map((r) => (
              <label key={r.value} className="segment">
                <input
                  type="radio"
                  name="word-rule"
                  value={r.value}
                  checked={rule === r.value}
                  onChange={() => setRule(r.value)}
                />
                <span>{r.label}</span>
              </label>
            ))}
          </fieldset>
          <button type="submit" className="btn btn--secondary" disabled={cleanWord(word) === ""}>
            Add word
          </button>
        </form>
        {full ? (
          <p className="alert" role="alert">
            That list has {MAX_WORDS} words, the most it can hold. Remove one to add another.
          </p>
        ) : null}
        {RULES.filter((r) => lists[r.value].length > 0).map((r) => (
          <div key={r.value} className="words-group">
            <h3 className="label label--small">{r.label}</h3>
            <ul className="words-list">
              {lists[r.value].map((w) => (
                <li key={w} className="word">
                  {w}
                  <button type="button" className="word-remove" aria-label={`Remove ${w}`} onClick={() => remove(w)}>
                    <CloseIcon />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p className="muted small">Used from the next translation, for both varieties. Saved in this browser only.</p>
      </div>
    </details>
  );
}
