"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { copyText } from "../lib/ui/clipboard";
import { addHistory, clearHistory, loadHistory, removeHistory, type HistoryEntry } from "../lib/ui/history";
import { loadWords, saveWords, type WordLists } from "../lib/ui/words";
import { rubyUnits } from "../lib/ui/ruby";
import { spaceReadings } from "../lib/ui/ruby-spacing";
import { clearDraft, loadDraft, saveDraft } from "../lib/ui/version";
import { Explanation } from "./explain";
import { FindWord } from "./find-word";
import { History } from "./history";
import { useNewVersion } from "./new-version";
import { Words } from "./words";
import {
  AlertIcon,
  ArrowRightIcon,
  CheckIcon,
  CopyIcon,
  ExplainIcon,
  LockIcon,
  Mark,
  MoonIcon,
  RefreshIcon,
  SunIcon,
  SwapIcon,
  WalletIcon,
} from "./icons";
import {
  addSpent,
  clearPassword,
  loadPassword,
  loadShowPinyin,
  loadSpent,
  loadTheme,
  loadVariety,
  resetSpent,
  savePassword,
  saveShowPinyin,
  saveTheme,
  saveVariety,
  type Spent,
  type Theme,
} from "../lib/ui/storage";
import {
  countChars,
  failureText,
  formatCost,
  formatUsd,
  MAX_NOTE_CHARS,
  MAX_SOURCE_CHARS,
  requestBalance,
  requestPinyin,
  requestTranslation,
  type BalanceOutcome,
  type TranslateOutcome,
} from "../lib/ui/translate-api";
import { detectDirection, type Direction } from "../lib/translation/direction";
import type { Formality, Segment, TargetVariety } from "../lib/translation/types";

/** `short` is for narrow screens. */
const VARIETIES: { value: TargetVariety; label: string; short: string }[] = [
  { value: "mainland", label: "Mainland", short: "Mainland" },
  { value: "sg-my", label: "Singapore/Malaysia", short: "SG/MY" },
];

const FORMALITY_OPTIONS: { value: Formality | undefined; label: string }[] = [
  { value: undefined, label: "Match text" },
  { value: "casual", label: "Casual" },
  { value: "polite", label: "Polite" },
];

const WARN_AT = 3800;
const NOTE_WARN_AT = 240;
const COPIED_MS = 2000;
const WRONG_PASSWORD = "That password isn't right. Please try again.";
/** Past this many characters the result switches from sign size to reading size. */
const LONG_RESULT_CHARS = 140;
const LONG_ENGLISH_CHARS = 200;
/** HTTP headers can only carry printable ASCII safely. */
const HEADER_SAFE = /^[\x20-\x7E]+$/;

const noopSubscribe = () => () => {};

type VersionProps = { version: string; reload(): void };

/** Renders the app only after hydration, so localStorage state never mismatches. */
export function Translator({
  version = process.env.APP_VERSION ?? "",
  reload = () => window.location.reload(),
}: Partial<VersionProps>) {
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  return mounted ? <App version={version} reload={reload} /> : <Shell actions={null}>{null}</Shell>;
}

/** Page frame: header (mark, wordmark, actions), main, and a floating notice. */
function Shell({ actions, notice, children }: { actions: ReactNode; notice?: ReactNode; children: ReactNode }) {
  return (
    <div className="page">
      <header className="topbar">
        <h1 className="brand">
          <Mark />
          <span>
            rojak<span className="brand-to">-to-</span>zh
          </span>
        </h1>
        <div className="topbar-actions">{actions}</div>
      </header>
      <main className="main">{children}</main>
      <div className="notice" aria-live="polite">
        {notice}
      </div>
    </div>
  );
}

const SINCE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * Header balance: what is left at DeepSeek, and what this device has spent.
 * DeepSeek has no spend-history API, so "spent" is the sum of priced requests.
 */
function SpendPill({
  balance,
  spent,
  onReset,
}: {
  balance: BalanceOutcome | null;
  spent: Spent | null;
  onReset(): void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Closes on a tap outside or Escape, like any popover.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const usd = balance?.ok ? (balance.balances.find((b) => b.currency === "USD") ?? balance.balances[0]) : null;
  const money = (amount: number) => (usd && usd.currency !== "USD" ? `${usd.currency} ${amount.toFixed(2)}` : formatUsd(amount));
  const label = balance === null ? "Balance…" : usd ? `${money(usd.total)} left` : "Balance unavailable";
  const empty = balance?.ok && !balance.available;

  return (
    <div className="spend" ref={rootRef}>
      <button
        type="button"
        className={`pill ${empty ? "pill--alert" : ""}`}
        aria-expanded={open}
        aria-controls="spend-panel"
        onClick={() => setOpen(!open)}
      >
        <WalletIcon />
        {label}
      </button>
      {open ? (
        <div id="spend-panel" className="card spend-panel">
          <h2 className="spend-title">DeepSeek balance</h2>
          {empty ? (
            <p className="alert">
              <AlertIcon />
              Out of credit. Top up in the DeepSeek console.
            </p>
          ) : null}
          {usd ? (
            <dl className="spend-rows">
              <dt>Topped up</dt>
              <dd>{money(usd.toppedUp)}</dd>
              <dt>Free credit</dt>
              <dd>{money(usd.granted)}</dd>
              <dt className="spend-total">Left</dt>
              <dd className="spend-total">{money(usd.total)}</dd>
            </dl>
          ) : (
            <p className="muted small">Couldn&apos;t read the balance right now.</p>
          )}
          <h2 className="spend-title">Spent on this device</h2>
          <div className="spend-device">
            <p>
              <span className="spend-amount">{formatCost(spent?.usd ?? 0)}</span>
              {spent ? (
                <span className="spend-since">since {SINCE_FORMAT.format(new Date(spent.since))}</span>
              ) : null}
            </p>
            <button type="button" className="btn btn--secondary btn--small" onClick={onReset} disabled={!spent}>
              Reset
            </button>
          </div>
          <p className="muted small">
            Worked out from each request&apos;s tokens and DeepSeek&apos;s prices. The DeepSeek console has the
            exact record, across all devices.
          </p>
        </div>
      ) : null}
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

/**
 * The translation with each syllable over its own character. Plain spans, not
 * <ruby>: a ruby box grows to fit its reading, which pulls the characters apart.
 */
function Ruby({ segments }: { segments: Segment[] }) {
  const root = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (root.current) spaceReadings(root.current);
  }, [segments]);

  return (
    <span ref={root}>
      {rubyUnits(segments).map(({ text, rt }, i) =>
        rt === null ? (
          text
        ) : (
          <span key={i} className="ruby">
            {text}
            {/* Screen readers read the Chinese once, without the pinyin. */}
            <span className="reading" aria-hidden="true">
              {rt}
            </span>
          </span>
        ),
      )}
    </span>
  );
}

type Failure = Extract<TranslateOutcome, { ok: false }>;

function App({ version, reload }: VersionProps) {
  // Text carried over a refresh to a new version; used once.
  const [draft] = useState(() => loadDraft());
  useEffect(clearDraft, []);
  const [password, setPassword] = useState<string | null>(() => loadPassword());
  const [gateMessage, setGateMessage] = useState<string | null>(null);
  const [variety, setVariety] = useState<TargetVariety>(() => loadVariety());
  const [sourceText, setSourceText] = useState(draft?.sourceText ?? "");
  // A correction to the detected direction; it lapses when the detection changes.
  const [corrected, setCorrected] = useState<Direction | null>(draft?.corrected ?? null);
  const [contextNote, setContextNote] = useState(draft?.contextNote ?? "");
  // Belongs to the message, so unlike the variety it is not remembered.
  const [formality, setFormality] = useState<Formality | undefined>(draft?.formality);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    /** Tells results apart, so an explanation never outlives its own. */
    id: number;
    sourceText: string;
    contextNote: string;
    text: string;
    pinyin: Segment[] | null;
    direction: Direction;
    variety: TargetVariety;
    costUsd: number | null;
  } | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [balance, setBalance] = useState<BalanceOutcome | null>(null);
  const [balanceTick, setBalanceTick] = useState(0);
  const [spent, setSpent] = useState<Spent | null>(() => loadSpent());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [words, setWords] = useState<WordLists>(() => loadWords());
  const [showPinyin, setShowPinyin] = useState(() => loadShowPinyin());
  const [error, setError] = useState<Failure | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  const formRef = useRef<HTMLFormElement>(null);
  const sourceRef = useRef<HTMLTextAreaElement>(null);
  const resultRef = useRef<HTMLElement>(null);
  const focusSourceNext = useRef(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Which translation is current, so late pinyin for an older one is dropped.
  const runRef = useRef(0);
  const resultId = useRef(0);

  const newVersion = useNewVersion(version, !loading && !result && !error && !formality, reload);

  function refresh() {
    saveDraft({ sourceText, contextNote, corrected, formality });
    reload();
  }

  // Not during a translation: refreshing would lose it.
  const notice =
    newVersion && !loading ? (
      <button type="button" className="btn btn--secondary" onClick={refresh}>
        <RefreshIcon />
        New version, refresh
      </button>
    ) : null;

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

  /** Back to the gate; the typed text stays. */
  function rejectPassword(message: string) {
    clearPassword();
    setGateMessage(message);
    setPassword(null);
  }

  // The balance loads after unlock and refreshes after each translation.
  useEffect(() => {
    if (password === null) return;
    let live = true;
    void requestBalance(password).then((outcome) => {
      if (!live) return;
      // The first request after unlocking, so a wrong password shows here.
      if (!outcome.ok && outcome.code === "wrong_password") rejectPassword(WRONG_PASSWORD);
      else setBalance(outcome);
    });
    return () => {
      live = false;
    };
  }, [password, balanceTick]);

  const detected = detectDirection(sourceText);
  const direction = corrected !== null && corrected !== detected ? corrected : detected;
  const toEnglish = direction === "zh-en";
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

  function changeSource(next: string) {
    if (next.trim() === "" || detectDirection(next) !== detected) setCorrected(null);
    setSourceText(next);
  }

  /** Empties everything that belongs to one message. The variety is remembered. */
  function resetMessage() {
    setSourceText("");
    setCorrected(null);
    setContextNote("");
    setFormality(undefined);
  }

  function changeWords(next: WordLists) {
    setWords(next);
    saveWords(next);
  }

  /** Adds one request to what this device has spent. */
  function countCost(usd: number | null) {
    if (usd !== null) setSpent(addSpent(usd, new Date().toISOString().slice(0, 10)));
    setBalanceTick((n) => n + 1);
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!canSubmit || password === null) return;
    const run = ++runRef.current;
    setLoading(true);
    setError(null);
    setResult(null);
    setExplaining(false);
    setCopyState("idle");
    const outcome = await requestTranslation({
      password,
      sourceText,
      contextNote,
      direction,
      targetVariety: variety,
      // The rest shapes Chinese to send; it says nothing about Chinese received.
      ...(!toEnglish && { formality, keepWords: words.keep, translateWords: words.translate }),
    });
    if (run !== runRef.current) return;
    if (outcome.ok) {
      // Long text: keep the skeleton until its pinyin is ready too, so the
      // result appears once, complete.
      const later = outcome.pinyinLater
        ? await requestPinyin(password, outcome.translation)
        : { pinyin: outcome.pinyin, costUsd: null };
      const costs = [outcome.costUsd, later.costUsd].filter((c): c is number => c !== null);
      const cost = costs.length ? costs.reduce((a, b) => a + b, 0) : null;
      countCost(cost);
      if (run !== runRef.current) return;
      setLoading(false);
      const translated = {
        text: outcome.translation,
        pinyin: later.pinyin,
        direction,
        variety,
        costUsd: cost,
      };
      setResult({ id: ++resultId.current, sourceText, contextNote, ...translated });
      setHistory(addHistory({ at: Date.now(), sourceText, contextNote, ...(!toEnglish && { formality }), ...translated }));
      // Ready for the next message, unless it is already being typed. The
      // translated one can be reopened from the recent translations.
      if (sourceRef.current?.value === sourceText) resetMessage();
      return;
    }
    setLoading(false);
    if (outcome.code === "wrong_password") {
      rejectPassword(outcome.message);
    } else {
      setError(outcome);
    }
  }

  /** Puts an earlier translation back as it was, without another request. */
  function reopen(entry: HistoryEntry) {
    const entryDirection = entry.direction ?? "en-zh";
    setSourceText(entry.sourceText);
    setCorrected(entryDirection);
    setContextNote(entry.contextNote);
    setVariety(entry.variety);
    setFormality(entry.formality);
    setResult({
      id: ++resultId.current,
      sourceText: entry.sourceText,
      contextNote: entry.contextNote,
      text: entry.text,
      pinyin: entry.pinyin,
      direction: entryDirection,
      variety: entry.variety,
      costUsd: entry.costUsd,
    });
    setExplaining(false);
    setError(null);
    setCopyState("idle");
    resultRef.current?.focus();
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
      <Shell actions={<ThemeToggle />} notice={notice}>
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
      </Shell>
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
  const [from, to] = toEnglish ? ["Chinese", "English"] : ["English", "Chinese"];
  const resultToEnglish = (result?.direction ?? direction) === "zh-en";
  const varietyLabel = (value: TargetVariety) => VARIETIES.find((v) => v.value === value)?.label;

  function resetSpending() {
    resetSpent();
    setSpent(null);
  }

  return (
    <Shell
      notice={notice}
      actions={
        <>
          <SpendPill balance={balance} spent={spent} onReset={resetSpending} />
          <ThemeToggle />
        </>
      }
    >
    <form ref={formRef} className="workspace" onSubmit={submit} noValidate>
      <div className="toolbar">
        <button
          type="button"
          className="direction"
          aria-label={`Direction: ${from} to ${to}. Switch to ${to} to ${from}.`}
          title={`Switch to ${to} to ${from}`}
          disabled={loading}
          onClick={() => setCorrected(toEnglish ? "en-zh" : "zh-en")}
        >
          {from}
          <ArrowRightIcon />
          <span className="direction-to">{to}</span>
          <SwapIcon />
        </button>
        {toEnglish ? null : (
          <fieldset className="segmented segmented--variety">
            <legend className="sr-only">Target variety</legend>
            {VARIETIES.map((v) => (
              <label key={v.value} className="segment" title={v.label}>
                <input
                  type="radio"
                  name="variety"
                  value={v.value}
                  aria-label={v.label}
                  checked={variety === v.value}
                  onChange={() => chooseVariety(v.value)}
                />
                <span className="variety-long">{v.label}</span>
                <span className="variety-short">{v.short}</span>
              </label>
            ))}
          </fieldset>
        )}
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
          onChange={(e) => changeSource(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Paste English to send, or Chinese to read"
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
            placeholder={toEnglish ? "e.g. reply from my landlord" : "e.g. texting my boss"}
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
          {toEnglish ? null : (
          <div className="tone" role="radiogroup" aria-labelledby="tone-label">
            <span className="label label--small" id="tone-label">
              Tone
            </span>
            <div className="segmented segmented--three">
              {FORMALITY_OPTIONS.map((f) => (
                <label key={f.label} className="segment">
                  <input
                    type="radio"
                    name="formality"
                    value={f.value ?? "auto"}
                    checked={formality === f.value}
                    onChange={() => setFormality(f.value)}
                  />
                  <span>{f.label}</span>
                </label>
              ))}
            </div>
          </div>
          )}
        </div>
      </section>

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

      <section ref={resultRef} tabIndex={-1} className="card pane pane--result" aria-label={resultToEnglish ? "English" : "Natural Chinese"}>
        <div className="pane-head">
          <h2 className="label">
            {resultToEnglish ? "English" : "Natural Chinese"}
            {resultToEnglish ? null : <span className="badge">{varietyLabel(result?.variety ?? variety)}</span>}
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
              <span>{failureText(error)}</span>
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
                  countChars(result.text) > (resultToEnglish ? LONG_ENGLISH_CHARS : LONG_RESULT_CHARS) && "result--long",
                  resultToEnglish && "result--en",
                  result.pinyin && showPinyin && "result--ruby",
                ]
                  .filter(Boolean)
                  .join(" ")}
                lang={resultToEnglish ? "en" : "zh-Hans"}
              >
                {result.pinyin && showPinyin ? <Ruby segments={result.pinyin} /> : result.text}
              </p>
              {result.pinyin || resultToEnglish ? null : (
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
            {result.costUsd !== null ? (
              <span className="cost">
                <span className="cost-label">This translation: </span>
                {formatCost(result.costUsd)}
              </span>
            ) : null}
            <span role="status" className="status">
              {copyState === "copied"
                ? "Copied"
                : copyState === "failed"
                  ? "Couldn't copy. Press and hold the text to copy it."
                  : ""}
            </span>
            <button
              type="button"
              className="btn btn--secondary btn--explain"
              aria-expanded={explaining}
              aria-controls="explanation"
              title="Ask the AI what it means and when it's used"
              onClick={() => setExplaining(!explaining)}
            >
              <ExplainIcon />
              Explain
            </button>
            <button type="button" className="btn btn--secondary" aria-label="Copy translation" onClick={copy}>
              {copyState === "copied" ? <CheckIcon /> : <CopyIcon />}
              <span>
                Copy<span className="copy-what"> translation</span>
              </span>
            </button>
          </div>
        ) : null}
        {result ? (
          <Explanation
            key={result.id}
            id="explanation"
            open={explaining}
            password={password}
            input={{
              chinese: resultToEnglish ? result.sourceText : result.text,
              english: resultToEnglish ? result.text : result.sourceText,
              direction: result.direction,
              targetVariety: result.variety,
              ...(result.contextNote.trim() !== "" && { contextNote: result.contextNote }),
            }}
            onCost={countCost}
            onWrongPassword={(failure) => rejectPassword(failure.message)}
          />
        ) : null}
      </section>
    </form>
    <FindWord
      password={password}
      variety={variety}
      onCost={countCost}
      onWrongPassword={(failure) => rejectPassword(failure.message)}
    />
    <Words lists={words} onChange={changeWords} />
    <History
      entries={history}
      busy={loading}
      varietyLabel={varietyLabel}
      onOpen={reopen}
      onRemove={(id) => setHistory(removeHistory(id))}
      onClear={() => setHistory(clearHistory())}
    />
    </Shell>
  );
}
