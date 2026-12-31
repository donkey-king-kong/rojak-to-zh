import type { ReactNode } from "react";
import type { WordNote } from "../lib/translation/assist-reply";

/** One Chinese word with its pinyin, meaning and use, like a dictionary entry. */
export function WordEntry({ word, action, children }: { word: WordNote; action?: ReactNode; children?: ReactNode }) {
  return (
    <li className="entry">
      <div className="entry-head">
        <p className="entry-word">
          <span className="entry-zh" lang="zh-Hans">
            {word.text}
          </span>{" "}
          {word.pinyin ? <span className="entry-pinyin">{word.pinyin}</span> : null}
        </p>
        {action}
      </div>
      <p className="entry-meaning">{word.meaning}</p>
      {word.usage ? <p className="entry-usage">{word.usage}</p> : null}
      {children}
    </li>
  );
}
