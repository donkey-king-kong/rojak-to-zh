---
version: 1
slug: "app-page-tsx"
primary_target: "app/page.tsx"
related_targets: ["app/translator.tsx"]
---

# Translator surface (app/page.tsx, app/translator.tsx)

Mode: Operate. Task: unlock once, paste source text, optionally a context note, pick a target variety, translate, copy. Phone and laptop, used mid-conversation; one user. Success: paste to copy with no zoom, no sideways scroll, no hunting; looks like a finished premium product.

Constraints: English UI; glossary terms in labels; system fonts (SF / Segoe + CJK fallback stack); browser stores only password and preferences (variety, pinyin shown, theme); WCAG AA in both themes; touch targets 44px+.

Chosen direction: replaces the wayfinding-signage world (2026-12-22). The owner chose the category standard, "clean premium app", benchmarked against DeepL and Linear; light/dark toggle that starts from the device setting; side-by-side panes on desktop.

## Direction contract

THESIS: A calm, precise translation workspace in the DeepL/Linear class: two panes, English in, Natural Chinese out, nothing else competing. Refuses the bare-form look (black outline boxes, stacked fields).

OWN-WORLD: Restrained. Neutral zinc ground and white surfaces with 1px hairline borders, 12px radii and soft low shadows; one jade accent (#0E7C66 light, #34C49A dark) for the primary action, focus and selection. Dark theme is a true near-black, not inverted grey. System UI type, tight tracking on headings, tabular figures for counts. Drawn SVG icons, one 1.75 stroke.

STORY: Unlock on a quiet centred card that shows one real example of what the tool does; then paste on the left, choose Mainland or Singapore/Malaysia in a segmented control, Translate, read the Chinese with pinyin on the right, Copy.

FIRST VIEWPORT: Desktop 1280: header (mark, wordmark, theme toggle); toolbar row (English → segmented variety, ⌘ Enter hint, Translate); two equal-height panes. Mobile 390: header; source card; segmented control and full-width Translate; result card.

FORM: Category standard executed at full craft. Signature moment: the result resolves in (blur and fade, 200ms, off under reduced motion) after a skeleton.

FINISH: screenshots at 390 and 1440 in both themes, detector run, DESIGN.md documented.
