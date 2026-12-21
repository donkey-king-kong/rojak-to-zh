# rojak-to-zh

Context-aware English-to-Chinese translator that writes natural, coherent Chinese instead of literal translations.

Planning lives in `docs/`. Build from `docs/HANDOFF.md`. Domain terms are in `GLOSSARY.md`; decisions are in `docs/adr/`.

UI work: product brief is `PRODUCT.md`. For any UI design or build, use the `impeccable` skill (new-work for the first surface, then `audit` and `polish`) and check the result against the `ui-ux-pro-max` priority table (accessibility, touch, layout, typography, forms). Note: the repo copy of `ui-ux-pro-max` is only its SKILL.md; its `scripts/search.py` and `references/` are not installed, so use the rules in SKILL.md itself.

Skill names in this repo: use `to-spec` (formerly `to-prd`) and `to-tickets` (formerly `to-issues`).

## Git workflow

Never work on `main`. New work goes on a feature branch (`feat/…`, `fix/…`, `chore/…`). When the owner says "go" or "proceed", follow the `pr` skill: commit, push the branch, open a PR assigned to `donkey-king-kong`, and merge it into main, all without asking.

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues for `donkey-king-kong/rojak-to-zh`, using the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
