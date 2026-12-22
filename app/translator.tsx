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
import { rubyUnits } from "../lib/ui/ruby";
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  CopyIcon,
  LockIcon,
  Mark,
  MoonIcon,
  SunIcon,
} from "./icons";
import {
  clearPassword,
  loadPassword,
  loadShowPinyin,
  loadTheme,
  loadVariety,
  savePassword,
  saveShowPinyin,
  saveTheme,
  saveVariety,
  type Theme,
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
      <header className="topbar">
        <h1 className="brand">
          <Mark />
          <span>
            rojak<span className="brand-to">-to-</span>zh
          </span>
        </h1>
        {mounted ? <ThemeToggle /> : null}
      </header>
      <main className="main">{mounted ? <App /> : null}</main>
    </div>
  );
}

function deviceTheme(): Theme {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Starts from the device setting; a choice made here is remembered. */
function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() => loadTheme() ?? deviceTheme());
  const next: Theme = theme === "dark" ? "light" : "dark";
  function toggle() {
    document.documentElement.dataset.theme = next;
    saveTheme(next);
    setTheme(next);
  }
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={toggle}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
    >
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}

/** The translation with each syllable over its own character. */
function Ruby({ segments }: { segments: Segment[] }) {
  return rubyUnits(segments).map(({ text, rt }, i) =>
    rt === null ? (
      text
    ) : (
      <ruby key={i}>
        {text}
        {/* Screen readers read the Chinese once, without the pinyin. */}
        <rt aria-hidden="true">{rt}</rt>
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
      <div className="gate-wrap">
        <form className="card gate" onSubmit={unlock}>
          <span className="gate-icon">
            <LockIcon />
          </span>
          <h2 className="gate-title">Enter the password</h2>
          <p className="muted" id="gate-hint">
            This tool is private. Enter the password once; this device remembers it.
          </p>
          {gateMessage ? (
            <p className="alert" role="alert">
              <AlertIcon />
              {gateMessage}
            </p>
          ) : null}
          <label className="label" htmlFor="password">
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
          <button type="submit" className="btn btn--primary btn--block">
            Unlock
          </button>
        </form>
        <figure className="sample" aria-label="Example">
          <p className="sample-en">Can help me or not?</p>
          <ArrowRightIcon />
          <p className="sample-zh" lang="zh-Hans">
            能帮我一下吗？
          </p>
        </figure>
      </div>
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

  const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
  const varietyLabel = (value: TargetVariety) => VARIETIES.find((v) => v.value === value)?.label;

  return (
    <form ref={formRef} className="workspace" onSubmit={submit} noValidate>
      <div className="toolbar">
        <div className="direction">
          <span className="lang">English</span>
          <ArrowRightIcon />
          <fieldset className="segmented">
            <legend className="sr-only">Target variety</legend>
            {VARIETIES.map((v) => (
              <label key={v.value} className="segment">
                <input
                  type="radio"
                  name="variety"
                  value={v.value}
                  checked={variety === v.value}
                  onChange={() => chooseVariety(v.value)}
                />
                <span>{v.label}</span>
              </label>
            ))}
          </fieldset>
        </div>
        <div className="action">
          <p className="keys" aria-hidden="true">
            <kbd>{isMac ? "⌘" : "Ctrl"}</kbd>
            <kbd>Enter</kbd>
          </p>
          <button
            type="submit"
            className="btn btn--primary btn--translate"
            disabled={!canSubmit}
            aria-busy={loading}
            aria-describedby="keys-hint"
          >
            {loading ? "Translating…" : "Translate"}
          </button>
          <span id="keys-hint" className="sr-only">
            Ctrl or Command plus Enter also translates.
          </span>
        </div>
      </div>

      <section className="card pane pane--source">
        <div className="pane-head">
          <label className="label" htmlFor="source">
            Source text
          </label>
          <span className={`count count--${counterState}`}>
            {sourceCount.toLocaleString("en-US")} / {MAX_SOURCE_CHARS.toLocaleString("en-US")}
          </span>
        </div>
        <textarea
          id="source"
          ref={sourceRef}
          className="source"
          value={sourceText}
          onChange={(e) => setSourceText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Paste Rojak or Standard English here"
          aria-describedby="source-limit"
          aria-invalid={sourceOver}
          rows={7}
          spellCheck={false}
        />
        <p id="source-limit" className={`limit limit--${counterState}`} aria-live="polite">
          {limitMessage}
        </p>
        <div className="note">
          <label className="label label--small" htmlFor="note">
            Context note <span className="optional">(optional)</span>
          </label>
          <input
            id="note"
            className="input input--note"
            type="text"
            value={contextNote}
            onChange={(e) => setContextNote(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="e.g. texting my boss"
            aria-describedby="note-hint"
            aria-invalid={noteOver}
            autoComplete="off"
          />
          <p id="note-hint" className={`limit ${noteOver ? "limit--over" : ""}`} aria-live="polite">
            {noteOver
              ? `${(noteCount - MAX_NOTE_CHARS).toLocaleString("en-US")} over the ${MAX_NOTE_CHARS}-character limit. Shorten it to translate.`
              : noteCount >= NOTE_WARN_AT
                ? `${noteCount} / ${MAX_NOTE_CHARS}`
                : ""}
          </p>
        </div>
      </section>

      <section className="card pane pane--result" aria-label="Natural Chinese">
        <div className="pane-head">
          <h2 className="label">
            Natural Chinese
            <span className="badge">{varietyLabel(result?.variety ?? variety)}</span>
          </h2>
          {result?.pinyin ? (
            <button
              type="button"
              className="switch"
              aria-pressed={showPinyin}
              onClick={togglePinyin}
            >
              <span className="switch-track" aria-hidden="true">
                <span className="switch-thumb" />
              </span>
              Pinyin
            </button>
          ) : null}
        </div>

        <div className="pane-body" aria-live="polite">
          {error ? (
            <p className="alert alert--block" role="alert">
              <AlertIcon />
              <span>
                {error.message}
                {error.code === "rate_limited" && error.retryAfterSeconds
                  ? ` Try again in ${error.retryAfterSeconds} s.`
                  : ""}
              </span>
            </p>
          ) : null}

          {loading ? (
            <div className="skeleton" aria-label="Translating">
              <span />
              <span />
              <span />
            </div>
          ) : null}

          {result ? (
            <div className="output">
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
                <p className="muted small">Pinyin unavailable for this one.</p>
              )}
            </div>
          ) : null}

          {!result && !loading && !error ? (
            <p className="placeholder">The translation appears here, ready to copy.</p>
          ) : null}
        </div>

        {result ? (
          <div className="pane-foot">
            <span role="status" className="status">
              {copyState === "copied"
                ? "Copied"
                : copyState === "failed"
                  ? "Couldn't copy. Press and hold the text to copy it."
                  : ""}
            </span>
            <button type="button" className="btn btn--secondary" onClick={copy}>
              {copyState === "copied" ? <CheckIcon /> : <CopyIcon />}
              Copy translation
            </button>
          </div>
        ) : null}
      </section>
    </form>
  );
}
