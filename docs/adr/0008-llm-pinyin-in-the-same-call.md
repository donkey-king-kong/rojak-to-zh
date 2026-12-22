# 8. Pinyin comes from the LLM, in the same call as the translation

Status: accepted (2026-12-22)

## Context

Every translation should show Hanyu Pinyin. A pinyin library was the obvious alternative, and `pinyin-pro` was tested: it gets common polyphones wrong (有空 read as kōng, 还得 as dé, 长得 as cháng dé, and the "V得" construction as dé). Wrong pinyin is worse than no pinyin. Choosing a reading needs the sentence's meaning, which the model writing the translation already has. Tokens are cheap.

## Decision

The translation call returns JSON (DeepSeek JSON mode) with the translation and word-level segments, each with its pinyin. No pinyin library. A second step runs only when that word list is unusable (below).

The code validates the segments: joined in order they must spell the translation, and each segment's syllable count must match its Chinese characters (erhua 儿 may merge into the previous syllable). Spaces are the one tolerated difference: the model often adds or drops one beside an English word, so the words are re-cut from the translation and what reaches the screen joins to it exactly. A word whose pinyin is malformed is shown without pinyin, and the rest keep theirs. If the words don't spell the translation, or no word is left with pinyin, the translation is returned without pinyin.

**Pinyin pass (2026-12-22, when the limit rose to 4,000 characters).** On long text the word list is almost always unusable: the model stops it about two-thirds of the way through and drops paragraph breaks. Redoing the whole translation doesn't help, so instead the finished translation is cut into paragraphs (long ones at sentence ends, at most 400 characters each) and each piece gets its pinyin from a separate pinyin-only request, all at once (`lib/translation/pinyin-pass.ts`). A piece is asked for twice at most; a piece that still fails is shown without pinyin, and the rest keep theirs. The same pass covers a short reply whose word list is missing or doesn't match. A request never fails because the pinyin is wrong.

**Long text skips the word list (2026-12-22).** Writing the word list was most of a long request's time (about 34 s for 3,900 characters), and it was thrown away anyway. So a source over 600 characters (`LONG_SOURCE_CHARS`) is translated without it: the reply is the Chinese only, marked `pinyinLater`, and the browser shows it and then asks `POST /api/pinyin` for the pinyin, which runs the pass above. Measured on 3,900 characters: Chinese after about 5 s, pinyin after about 8 s, US$0.019 in total, pinyin on 98–100% of characters.

## Consequences

- Many more output tokens per request, so higher latency, growing with the length of the text.
- The pinyin can still be wrong: validation checks alignment and counts, not readings or tones.
- The reply must now be valid JSON. A blank or unparseable reply is retried once, then fails as `bad_response`.
- Long texts make extra calls: one for the Chinese, then one or two per paragraph in parallel for the pinyin, from a second endpoint behind the same password and rate limits. Short texts with a good word list make one call and cost the same as before.
- Only the request settings and prompt are provider-specific; switching provider means checking it supports JSON mode (ADR-0006).
