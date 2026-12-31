# Glossary

Domain terms for rojak-to-zh. Use these words in code, tickets and docs; avoid the listed synonyms.

## Input

- **Rojak English**: colloquial Singapore/Malaysia English (Singlish/Manglish). It mixes English with discourse particles (*lah, leh, lor, meh*), Malay/Hokkien/Cantonese loanwords (*shiok, paiseh, kiasu, makan, tapau*) and local grammar (*"can or not?"*, *"you eat already?"*). This is the **primary** input the product is designed around.
  _Avoid_: "broken English", "slang input".
- **Standard English**: ordinary English (emails, articles, chat) with no local features. Supported as a **secondary** input; the same natural-Chinese goal applies.
- **Context note**: an optional short note from the user describing the situation (e.g. "texting my boss", "chatting with a friend about dinner"). It is never translated; it only steers meaning and tone, mainly for short or ambiguous source text like *"Can or not?"*.
  _Avoid_: "prompt" (that's the instructions we send the model), "history".
- **Source text**: whatever the user submits, whether Rojak English, Standard English or a mix. Other input kinds may be added later. The whole source text is translated in one go, so each sentence is read in light of the others.

- **Direction**: English to Chinese (messages to send) or Chinese to English (messages received), detected from the source text (ADR-0014). Terms such as natural Chinese, target variety, kept English and pinyin belong to English to Chinese.

## Output

- **Natural Chinese**: Chinese that reads as if a native speaker wrote it. It keeps the meaning and tone of the source text instead of rendering it word for word.
  _Avoid_: "literal translation" (that is the thing we're trying not to produce).
- **Target variety**: which regional Chinese the output uses. The user picks it per translation:
  - **Mainland**: simplified characters, mainland vocabulary (菜市场, 公共住房).
  - **Singapore/Malaysia**: simplified characters, local vocabulary (巴刹, 组屋).
  _Avoid_: "dialect" (that means Hokkien, Cantonese, etc., not a written variety).
- **Kept English**: an English word left as-is in the Chinese output because a native speaker would naturally say it in English (e.g. 我们在做一个 app, not 应用程序). Keeping it is a feature, not a translation failure. The translator decides which words to keep, based on the target variety, unless a word list says otherwise.
  _Avoid_: "untranslated word" (that implies a mistake).
- **Word lists**: the owner's own English words, each marked "keep in English" or "always translate". They override the translator's choice (ADR-0011). Shown in the app as "Your words".
- **Pinyin**: Hanyu Pinyin with tone marks, shown above Chinese characters only. Kept English, digits and punctuation get none.
- **Tone match**: the translation keeps the register of the source text. Casual chat stays casual (*"Wah shiok lah"* → 哇，爽啊！), polite email stays polite. The owner can override it per message with **Tone**: Match text (default), Casual or Polite (ADR-0012). The result is the translation only (plus a copy button), with no notes or alternatives.
- **Explanation**: what a piece of Chinese means and when it is used, written by the model in English when the owner taps **Explain** (ADR-0016). Always about the Chinese, whichever direction it came from.
- **Find a word**: from an idea described in English to Chinese words that fit it. Not a translation: the description itself is never translated.

## Quality

- **Example set**: the list of source texts with reference translations in `docs/examples.md`, used to check that changes to the translator instructions don't make output worse.
- **Reference translation**: one good translation chosen by the owner for an example. Output doesn't have to match it word for word; it's the yardstick for the owner's read-through.
- **Hard check**: an automatic yes/no test on output (e.g. mainly Chinese, no leftover "lah", "app" kept). Hard checks never judge naturalness; only the owner does.
