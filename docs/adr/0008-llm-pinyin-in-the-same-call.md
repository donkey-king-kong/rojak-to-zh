# 8. Pinyin comes from the LLM, in the same call as the translation

Status: accepted (2026-12-22)

## Context

Every translation should show Hanyu Pinyin. A pinyin library was the obvious alternative, and `pinyin-pro` was tested: it gets common polyphones wrong (有空 read as kōng, 还得 as dé, 长得 as cháng dé, and the "V得" construction as dé). Wrong pinyin is worse than no pinyin. Choosing a reading needs the sentence's meaning, which the model writing the translation already has. Tokens are cheap.

## Decision

The translation call returns JSON (DeepSeek JSON mode) with the translation and word-level segments, each with its pinyin. No pinyin library, and no second call.

The code validates the segments: joined in order they must spell the translation, and each segment's syllable count must match its Chinese characters (erhua 儿 may merge into the previous syllable). Spaces are the one tolerated difference: the model often adds or drops one beside an English word, so the words are re-cut from the translation and what reaches the screen joins to it exactly. A word whose pinyin is malformed is shown without pinyin, and the rest keep theirs. If the words don't spell the translation, or no word is left with pinyin, the translation is returned without pinyin.

On long text the model leaves the segments out of roughly one reply in three. Such a reply is retried once; if the retry is no better or fails, the first translation is returned without pinyin. A request never fails because the pinyin is wrong.

## Consequences

- Many more output tokens per request, so higher latency, growing with the length of the text.
- The pinyin can still be wrong: validation checks alignment and counts, not readings or tones.
- The reply must now be valid JSON. A blank or unparseable reply is retried once, then fails as `bad_response`.
- Some requests make two calls (the retry), which costs more tokens and time.
- Only the request settings and prompt are provider-specific; switching provider means checking it supports JSON mode (ADR-0006).
