# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router, TypeScript) on Vercel's free tier. See docs/adr/0005-nextjs-on-vercel.md.

## Users

v1 has one user: the owner, a Singapore/Malaysia English speaker who needs to send messages in Chinese. Typical jobs: replying in a chat, writing a short message or email, or posting something, where the Chinese must sound like a real person wrote it. Used on phone and laptop, often mid-conversation, so speed and a short path from paste to copy matter most.

## Product Purpose

Turn Rojak English (Singlish/Manglish) and Standard English into natural Chinese that keeps the meaning and tone of the original. Success: the owner copies the result and sends it without editing it to make it sound less like a machine translation.

It also turns the Chinese replies the owner receives into plain English that keeps the sender's meaning and tone (docs/adr/0014).

## Positioning

Generic translators translate literally and misread Singlish. This one understands local particles, loanwords and grammar, matches tone, lets the user choose Mainland or Singapore/Malaysia Chinese, and keeps English words where a native speaker would (e.g. 我们在做一个 app).

## Operating Context

- Flow: paste the source text, optionally add a context note ("texting my boss"), pick the target variety, translate, copy, then paste into WhatsApp/Telegram/email.
- Password-protected personal tool; no accounts; recent translations are kept in the browser only (docs/adr/0004, 0007, 0010).
- On the owner's MacBook it also drops down from a menu bar icon (docs/adr/0013).
- A translation takes a few seconds (LLM call, docs/adr/0006).

## Capabilities and Constraints

- Inputs: source text (max 4,000 characters), optional context note, target variety (Mainland / Singapore/Malaysia; default Mainland, last choice remembered).
- Output: one translation in simplified characters, with Hanyu Pinyin above the Chinese words (can be hidden; docs/adr/0008), plus a copy button that copies only the Chinese, and the US$ cost of that translation. No notes or alternatives in the result itself; Explain gives them on request.
- Spending: the header shows the DeepSeek balance left; tapping it shows topped-up and free credit and the US$ spent from this device (resettable). DeepSeek has no spend-history API, so spend is priced per request (docs/adr/0009).
- Direction: detected from the source text, with a button to correct it. Chinese to English shows no pinyin, variety, tone or word lists.
- Tone: matches the source text unless the owner picks Casual or Polite for that message (docs/adr/0012).
- After a translation, the source text, context note, tone and any direction correction reset for the next message; the result stays. A failed translation keeps them.
- Explain: a button beside Copy asks the AI what the Chinese means, when it is used, what else it could mean, and which words are worth knowing. It opens under the result, in both directions (docs/adr/0016).
- Find a word: describe an idea in English and get up to six Chinese words, each with pinyin, usage, an example and a copy button (docs/adr/0016).
- Word lists: the owner can mark English words to always keep or always translate (docs/adr/0011).
- Recent translations: the last 30 on this device, to reopen, copy or delete.
- New versions: on coming back to the page, an empty one refreshes itself; otherwise a button offers it and keeps the typed text (docs/adr/0015).
- Errors the UI must handle: wrong password, text too long, rate limited, translation failed.
- UI language: English.
- Terminology: follow GLOSSARY.md (Source text, Context note, Target variety, Kept English, Natural Chinese).
- Undecided: product name and logo beyond the repo name "rojak-to-zh".

## Brand Commitments

None yet. Must not fabricate users, testimonials or usage numbers.

## Evidence on Hand

- docs/examples.md: example source texts with reference translations (draft). Real sample content for UI mockups and empty states.
- No logo, imagery or brand assets exist.

## Product Principles

1. Paste to copy in as few steps as possible; translating is the only job.
2. The output is what matters; the UI recedes around the source text and the result.
3. Natural over literal: kept English and tone match are features, never shown as errors.
4. Personal and private: nothing stored on the server, nothing that implies an account or a public service.

## Accessibility & Inclusion

Mixed English/Chinese text must render cleanly in both scripts (Chinese font fallback, readable line height). Meet WCAG AA contrast and keyboard use; the copy action must work on touch screens.
