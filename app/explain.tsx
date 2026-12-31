import { useEffect, useRef, useState } from "react";
import type { ExplainInput } from "../lib/translation/assist-prompt";
import { failureText, formatCost, requestExplanation, type ApiFailure, type ExplainOutcome } from "../lib/ui/translate-api";
import { AlertIcon, RefreshIcon } from "./icons";
import { WordEntry } from "./word-entry";

/**
 * What the Chinese means and when it is used, opened under the result
 * (ADR-0016). Asks once when it first opens; it stays mounted while hidden, so
 * showing it again costs nothing. Give it a new `key` for each result.
 */
export function Explanation({
  id,
  open,
  password,
  input,
  onCost,
  onWrongPassword,
}: {
  id: string;
  open: boolean;
  password: string;
  input: ExplainInput;
  onCost(usd: number | null): void;
  onWrongPassword(failure: ApiFailure): void;
}) {
  const [outcome, setOutcome] = useState<ExplainOutcome | null>(null);
  const asked = useRef(false);

  async function ask() {
    asked.current = true;
    setOutcome(null);
    const next = await requestExplanation(password, input);
    // Counted even if the panel is gone by now: it was paid for.
    if (next.ok) onCost(next.costUsd);
    else if (next.code === "wrong_password") return onWrongPassword(next);
    setOutcome(next);
  }

  useEffect(() => {
    if (open && !asked.current) void ask();
  });

  return (
    <section id={id} className="explain" aria-label="Explanation" hidden={!open}>
      <div aria-live="polite" aria-busy={outcome === null}>
        {outcome === null ? (
          <>
            <p className="muted small">Working out what it means and when it&apos;s used…</p>
            <div className="skeleton" aria-hidden="true">
              <span />
              <span />
            </div>
          </>
        ) : outcome.ok ? (
          <div className="explain-body">
            <div className="explain-part">
              <h3>What it means</h3>
              <p>{outcome.explanation.meaning}</p>
            </div>
            {outcome.explanation.usage ? (
              <div className="explain-part">
                <h3>When it&apos;s used</h3>
                <p>{outcome.explanation.usage}</p>
              </div>
            ) : null}
            {outcome.explanation.alternatives.length > 0 ? (
              <div className="explain-part">
                <h3>It could also mean</h3>
                <ul>
                  {outcome.explanation.alternatives.map((other) => (
                    <li key={other}>{other}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {outcome.explanation.words.length > 0 ? (
              <div className="explain-part">
                <h3>Words to know</h3>
                <ul className="entries">
                  {outcome.explanation.words.map((word, i) => (
                    <WordEntry key={i} word={word} />
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="alert" role="alert">
            <AlertIcon />
            {failureText(outcome)}
          </p>
        )}
      </div>
      {outcome ? (
        <div className="assist-foot">
          <p className="muted small">
            {outcome.ok ? "Written by AI, so it can be wrong." : null}
            {outcome.ok && outcome.costUsd !== null ? ` ${formatCost(outcome.costUsd)}` : null}
          </p>
          <button type="button" className="btn btn--quiet btn--small" onClick={() => void ask()}>
            <RefreshIcon />
            {outcome.ok ? "Explain again" : "Try again"}
          </button>
        </div>
      ) : null}
    </section>
  );
}
