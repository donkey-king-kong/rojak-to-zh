"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { copyText } from "../lib/ui/clipboard";
import {
  clearPassword,
  loadPassword,
  loadShowPinyin,
  loadVariety,
  savePassword,
  saveShowPinyin,
  saveVariety,
} from "../lib/ui/storage";
import {
  countChars,
  MAX_NOTE_CHARS,
  MAX_SOURCE_CHARS,
  requestTranslation,
  type TranslateOutcome,
} from "../lib/ui/translate-api";
import type { Segment, TargetVariety } from "../lib/translation/types";

const VARIETIES: { value: TargetVariety; label: string }[] = [
  { value: "mainland", label: "Mainland" },
  { value: "sg-my", label: "Singapore/Malaysia" },
];

const WARN_AT = 1800;
const NOTE_WARN_AT = 240;
const COPIED_MS = 2000;
/** Past this many characters the result switches from sign size to reading size. */
const LONG_RESULT_CHARS = 140;
/** HTTP headers can only carry printable ASCII safely. */
const HEADER_SAFE = /^[\x20-\x7E]+$/;

const noopSubscribe = () => () => {};

/** Renders the app only after hydration, so localStorage state never mismatches. */
export function Translator() {
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  return (
    <div className="page">
      <header className="strip">
        <h1>
          <span className="bullet" aria-hidden="true" />
          rojak-to-zh
        </h1>
      </header>
      <main className="sheet">{mounted ? <App /> : null}</main>
    </div>
  );
}

/** The translation with its pinyin over each Chinese word. */
function Ruby({ segments }: { segments: Segment[] }) {
  return segments.map(({ text, pinyin }, i) =>
    pinyin === null ? (
      text
    ) : (
      <ruby key={i}>
        {text}
        {/* Screen readers read the Chinese once, without the pinyin. */}
        <rt aria-hidden="true">{pinyin}</rt>
      </ruby>
    ),
  );
}

type Failure = Extract<TranslateOutcome, { ok: false }>;

function App() {
  const [password, setPassword] = useState<string | null>(() => loadPassword());
  const [gateMessage, setGateMessage] = useState<string | null>(null);
  const [variety, setVariety] = useState<TargetVariety>(() => loadVariety());
  const [sourceText, setSourceText] = useState("");
  const [contextNote, setContextNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    text: string;
    pinyin: Segment[] | null;
    variety: TargetVariety;
  } | null>(null);
  const [showPinyin, setShowPinyin] = useState(() => loadShowPinyin());
  const [error, setError] = useState<Failure | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  const formRef = useRef<HTMLFormElement>(null);
  const sourceRef = useRef<HTMLTextAreaElement>(null);
  const focusSourceNext = useRef(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (password !== null && focusSourceNext.current) {
      focusSourceNext.current = false;
      sourceRef.current?.focus();
    }
  }, [password]);

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const sourceCount = countChars(sourceText);
  const noteCount = countChars(contextNote);
  const sourceOver = sourceCount > MAX_SOURCE_CHARS;
  const noteOver = noteCount > MAX_NOTE_CHARS;
  const canSubmit = sourceText.trim() !== "" && !sourceOver && !noteOver && !loading;

  function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const entered = String(new FormData(event.currentTarget).get("password") ?? "");
    if (entered === "") return;
    if (!HEADER_SAFE.test(entered)) {
      setGateMessage("Use only English letters, numbers and symbols.");
      return;
    }
    savePassword(entered);
    focusSourceNext.current = true;
    setGateMessage(null);
    setPassword(entered);
  }

  function chooseVariety(next: TargetVariety) {
    setVariety(next);
    saveVariety(next);
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!canSubmit || password === null) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setCopyState("idle");
    const outcome = await requestTranslation({
      password,
      sourceText,
      contextNote,
      targetVariety: variety,
    });
    setLoading(false);
    if (outcome.ok) {
      setResult({ text: outcome.translation, pinyin: outcome.pinyin, variety });
    } else if (outcome.code === "wrong_password") {
      clearPassword();
      setGateMessage(outcome.message);
      setPassword(null);
    } else {
      setError(outcome);
    }
  }

  function togglePinyin() {
    setShowPinyin(!showPinyin);
    saveShowPinyin(!showPinyin);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void submit();
    }
  }

  async function copy() {
    if (!result) return;
    const ok = await copyText(result.text);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    if (!ok) {
      // Stays until the next copy or translation, so it can be read.
      setCopyState("failed");
      return;
    }
    setCopyState("copied");
    copiedTimer.current = setTimeout(() => setCopyState("idle"), COPIED_MS);
  }

  if (password === null) {
    return (
      <form className="plate plate--light gate" onSubmit={unlock}>
        <h2 className="plate-title">Password</h2>
        <p className="hint" id="gate-hint">
          This tool is private. Enter the password once; this device remembers it.
        </p>
        {gateMessage ? (
          <p className="error" role="alert">
            {gateMessage}
          </p>
        ) : null}
        <label className="field-label" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          autoFocus
          aria-describedby="gate-hint"
          className="input"
        />
        <button type="submit" className="btn btn--primary">
          Unlock
        </button>
      </form>
    );
  }

  const nearLimit = sourceCount >= WARN_AT;
  const counterState = sourceOver ? "over" : nearLimit ? "near" : "ok";
  const overBy = sourceCount - MAX_SOURCE_CHARS;
  const limitMessage = sourceOver
    ? `${overBy.toLocaleString("en-US")} over the limit. Shorten it to translate.`
    : nearLimit
      ? `${(MAX_SOURCE_CHARS - sourceCount).toLocaleString("en-US")} characters left.`
      : "";

  return (
    <>
      <form ref={formRef} className="stack" onSubmit={submit} noValidate>
        <section className="plate plate--light">
          <div className="plate-head">
            <label className="field-label" htmlFor="source">
              Source text
            </label>
            <span className={`count count--${counterState}`}>
              {sourceCount.toLocaleString("en-US")} / {MAX_SOURCE_CHARS.toLocaleString("en-US")}
            </span>
          </div>
          <textarea
            id="source"
            ref={sourceRef}
            className="input input--area"
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Paste Rojak or Standard English here"
            aria-describedby="source-limit"
            aria-invalid={sourceOver}
            rows={6}
            spellCheck={false}
          />
          <p id="source-limit" className={`hint hint--limit hint--${counterState}`} aria-live="polite">
            {limitMessage}
          </p>

          <label className="field-label field-label--spaced" htmlFor="note">
            Context note <span className="optional">(optional)</span>
          </label>
          <input
            id="note"
            className="input"
            type="text"
            value={contextNote}
            onChange={(e) => setContextNote(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="e.g. texting my boss"
            aria-describedby="note-hint"
            aria-invalid={noteOver}
            autoComplete="off"
          />
          <p
            id="note-hint"
            className={`hint hint--limit ${noteOver ? "hint--over" : ""}`}
            aria-live="polite"
          >
            {noteOver
              ? `${(noteCount - MAX_NOTE_CHARS).toLocaleString("en-US")} over the ${MAX_NOTE_CHARS}-character limit. Shorten it to translate.`
              : noteCount >= NOTE_WARN_AT
                ? `${noteCount} / ${MAX_NOTE_CHARS}`
                : ""}
          </p>
        </section>

        <fieldset className="varieties">
          <legend className="field-label">Target variety</legend>
          <div className="chips">
            {VARIETIES.map((v) => (
              <label key={v.value} className={`chip chip--${v.value}`}>
                <input
                  type="radio"
                  name="variety"
                  value={v.value}
                  checked={variety === v.value}
                  onChange={() => chooseVariety(v.value)}
                />
                <span className="bullet" aria-hidden="true" />
                <span className="chip-text">{v.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="action">
          <button
            type="submit"
            className={`btn btn--primary btn--${variety}`}
            disabled={!canSubmit}
            aria-busy={loading}
          >
            <span className="bullet" aria-hidden="true" />
            {loading ? "Translating…" : "Translate"}
          </button>
          <p className="hint hint--keys">
            <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Enter</kbd> also translates
          </p>
        </div>
      </form>

      <div className="slot" aria-live="polite">
        {error ? (
          <p className="error error--block" role="alert">
            {error.message}
            {error.code === "rate_limited" && error.retryAfterSeconds
              ? ` Try again in ${error.retryAfterSeconds} s.`
              : ""}
          </p>
        ) : null}

        {loading ? (
          <section className="plate plate--dark plate--loading" aria-label="Translating">
            <span className="dots" aria-hidden="true">
              <span /> <span /> <span />
            </span>
          </section>
        ) : null}

        {result ? (
          <section className={`plate plate--dark plate--${result.variety}`} aria-label="Natural Chinese">
            <div className="plate-head">
              <h2 className="plate-title plate-title--dark">
                <span className="bullet" aria-hidden="true" />
                Natural Chinese
                <span className="plate-sub">
                  {VARIETIES.find((v) => v.value === result.variety)?.label}
                </span>
              </h2>
              {result.pinyin ? (
                <button
                  type="button"
                  className="toggle"
                  aria-pressed={showPinyin}
                  onClick={togglePinyin}
                >
                  <span className="bullet" aria-hidden="true" />
                  Pinyin
                </button>
              ) : null}
            </div>
            <p
              className={[
                "result",
                countChars(result.text) > LONG_RESULT_CHARS && "result--long",
                result.pinyin && showPinyin && "result--ruby",
              ]
                .filter(Boolean)
                .join(" ")}
              lang="zh-Hans"
            >
              {result.pinyin && showPinyin ? <Ruby segments={result.pinyin} /> : result.text}
            </p>
            {result.pinyin ? null : (
              <p className="note">Pinyin unavailable for this one.</p>
            )}
            <div className="plate-foot">
              <button type="button" className="btn btn--invert" onClick={copy}>
                Copy translation
              </button>
              <span role="status" className="copied">
                {copyState === "copied"
                  ? "Copied"
                  : copyState === "failed"
                    ? "Couldn't copy. Press and hold the text to copy it."
                    : ""}
              </span>
            </div>
          </section>
        ) : null}
      </div>
    </>
  );
}
