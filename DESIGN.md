# Design

The visual system for rojak-to-zh. Product truth lives in PRODUCT.md; the translator surface's direction is in `.impeccable/surfaces/app-page-tsx.md`. Tokens are CSS custom properties in `app/globals.css`.

## World

A clean premium workspace, benchmarked against DeepL and Linear: calm neutrals, white (or near-black) surfaces, hairline borders, soft low shadows and one jade accent. The UI recedes; the Chinese result is the largest, darkest thing on the page.

## Colour (Restrained)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | #f6f6f7 | #0c0d0f | Page ground |
| `--surface` | #ffffff | #151619 | Cards, inputs |
| `--surface-2` | #f4f4f5 | #1c1d21 | Context note well, segmented track, hovers |
| `--border` / `--border-strong` | #e4e4e7 / #d4d4d8 | #26272c / #34353b | Hairlines / input edges |
| `--text` / `--text-2` / `--text-3` | #18181b / #52525b / #6b6b74 | #ededef / #b4b4bb / #8e8e96 | Body / secondary / placeholders and counts (all at least 4.5:1) |
| `--accent` | #0e7c66 | #34c49a | Primary button, switch on, mark, focus ring |
| `--accent-soft` / `--accent-text` | #e3f3ee / #0b6956 | jade 12% / #5ad6b0 | Badge, gate icon, selection |
| `--ruby` | #0b6956 | #7fe0c2 | Pinyin above the Chinese |
| `--danger` | #b42318 | #ff8a80 | Errors and over-limit counts only |

Theme: follows `prefers-color-scheme` until the header toggle is used; then `data-theme` on `<html>` (set before paint from `rojak.theme`) wins.

## Type

System UI stack (SF on Apple, Segoe on Windows), with the CJK stack (PingFang SC first) for Chinese. Headings 600–650 weight with -0.02 to -0.025em tracking. Counts use tabular figures. Result: 1.75rem (2rem on desktop) at 500; past 140 characters it drops to reading size (about 1.25rem, 400). Pinyin is the UI face at 0.44em, minimum 12px, not selectable.

## Shape and depth

Radii: 14px cards, 10px controls, 9px segments, pills for badges. Shadows are soft and offset (`--shadow`, `--shadow-lift` for the gate card); no hard offset shadows, no glow. Focus is a 3px jade ring.

## Components

- **Top bar:** mark (jade tile with 中, `app/icons.tsx`), wordmark with "-to-" muted, theme toggle as an icon button.
- **Segmented control:** two radio segments on a `--surface-2` track; the checked one lifts to `--surface`.
- **Panes:** cards with a 3.75rem head (label left, count or Pinyin switch right) separated by a hairline; the result pane has a foot with the status and Copy.
- **Direction button:** first in the toolbar, always shown: "English → Chinese" or "Chinese → English" with the target in jade and a swap icon. The variety selector follows it only when the target is Chinese.
- **English result:** the UI face at 1.375rem (1.125rem past 200 characters), a step under the Chinese.
- **Tone:** a three-part segmented control under the context note, on a `--bg` track because it sits in the `--surface-2` well.
- **Explain:** a secondary button before Copy, jade-soft while open. The explanation unfolds under it in the result pane, not in a popover: it is too long for one, and the popup is too narrow. Reading size (0.9375rem), with a line saying AI wrote it.
- **Word entry:** Chinese at 1.25rem with pinyin beside it, then the meaning in semibold and the usage in `--text-2`; hairlines between entries. Shared by Explain and Find a word.
- **Find a word:** a folded card, first under the panes; examples sit in a `--surface-2` well.
- **Your words:** a folded card under the panes; add a word with its rule, remove it from its pill.
- **Recent translations:** a folded card under the panes, with a count, like Your words; hairline rows with the Chinese first, then the source text and time, each cut to one line. Hidden when empty.
- **New version:** a secondary button with the lift shadow, floating at the bottom centre so nothing shifts; only when a newer version is deployed and the page has text or a result.
- **Buttons:** primary (jade, full width on phones), secondary (surface with strong border), icon. 44px minimum height, except in a narrow window with a mouse (see Layout).
- **Icons:** one drawn family, 24px grid, 1.75 stroke, round caps. No emoji or glyph icons.

## Layout

Narrow (under 56rem): direction and variety in one row, source card, full-width Translate, result card, stacked. Labels sit beside their fields, the source text grows with its content, and its heading is for screen readers only. From 56rem: a toolbar row (direction and variety on the left, keyboard hint and Translate on the right) above two equal panes side by side, max width 76rem.

Narrow with a mouse (the menu bar popup, 440 × 680): controls thin down to 30–36px and long source text scrolls in place, so the result and Copy are visible without scrolling the page. Touch keeps 44px.

## Motion

One moment: the result resolves in (fade, 6px blur, 4px rise, 220ms expo ease-out) after a shimmer skeleton. Controls transition at 150–180ms. Everything is cut under `prefers-reduced-motion`.
