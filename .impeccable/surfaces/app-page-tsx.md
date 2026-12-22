---
version: 1
slug: "app-page-tsx"
primary_target: "app/page.tsx"
related_targets: []
---

# Translator surface (app/page.tsx)

Mode: Operate. Task: paste source text, optionally a context note, pick a target variety, translate, copy. Phone-first, used mid-conversation; one user. Success: paste to copy with no zoom, no scroll sideways, no hunting.

Constraints: English UI; glossary terms in labels; system fonts only (CJK fallback stack); nothing stored but password and last variety; WCAG AA; touch targets 44px+.

Chosen direction: public wayfinding signage (assigned by roll, seed 7ef3a656, my list position 4, unattended run). Memorable moment: the translation lands on a charcoal sign plate in big white Chinese, like a bilingual station sign.

## Direction contract

THESIS: The page is a sign system, not a chat app or a form. Input is a pale sheet; the answer is a charcoal sign plate. Refuses the chat-bubble and two-pane "translator box" defaults.

OWN-WORLD: Charcoal #22262B plates with white type on a pale cool-grey ground #EEF0F2; ink #1B1F24. One route-bullet accent per variety (Mainland vermilion #B3261E, Singapore/Malaysia green #0B6B4D), used only on round bullets and the active chip edge. Alert colour (amber-red) reserved for errors alone. Helvetica-style grotesk, bold labels in small caps, tabular figures for the count; no shadows, 2px radii, hard 2px rules, round bullets. Recognisable with content removed: a charcoal slab with a round coloured bullet and a bold white label.

STORY: The visitor sees "paste here", picks a line (variety) by tapping a bullet chip, presses Translate, and reads the answer on the plate; Copy is the sign's single big action.

FIRST VIEWPORT: 375px wide: slim charcoal header strip with bullet + "rojak-to-zh"; below, the Source text plate (label, tall textarea, count at right); context note single line; the two variety chips side by side at 48px; full-width Translate button in charcoal. Result plate appears under the button; desktop 1280: centred 880px column, source and result stacked, variety chips beside the Translate button.

FORM: Wayfinding signage, position 4 of 7, seed key 7ef3a656. Signature interaction: choosing a variety slides the bullet colour into the Translate button's leading bullet and the result plate's header, so the line colour follows the answer. Motion 150ms, off under prefers-reduced-motion.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
