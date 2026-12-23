# 14. Chinese to English, by detecting the source language

Status: accepted (2026-12-23)

## Context

The owner sends Chinese messages with this tool and then gets Chinese replies. Reading those needs the opposite job: English that carries what the sender means, including hints and soft refusals.

## Decision

- The app detects the direction from the source text: more Chinese characters than Latin words means Chinese to English. A direction button at the top ("English → Chinese") says which way it goes and corrects a wrong guess; the correction lapses when the text is cleared or changes language.
- Chinese to English has its own system prompt: plain, natural English that keeps the sender's tone, with no notes. It accepts simplified and traditional characters.
- The target variety, tone choice and word lists shape Chinese to send, so they are hidden and not sent. The context note still applies, for example to say how a name is spelled.
- `POST /api/translate` takes an optional `direction`: `en-zh` (the default) or `zh-en`. English output has no pinyin, so `pinyin` is `null` and there is no second request, even for long text.

## Consequences

- Heavily mixed text can be detected wrongly ("meeting 改到 Friday"); that is what the button is for.
- `npm run eval` covers only English to Chinese. Check this direction by eye when its prompt changes.
