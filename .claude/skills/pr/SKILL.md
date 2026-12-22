---
name: pr
description: Ship work through a feature branch and pull request. Use when the owner says "go", "proceed", "ship it", "commit", or asks to open/merge a PR. Commits, pushes the feature branch, opens a PR assigned to donkey-king-kong, and merges it into main.
---

# PR workflow

Never commit or push directly to `main`. All work lands through a PR.

## Before starting new work

If on `main`, create a feature branch first:

```bash
git switch main
git pull --ff-only
git switch -c <type>/<short-slug>   # type: feat | fix | chore | docs | refactor | test
```

## Message format

Commits and PR titles use `type: subject` (Conventional Commits). Types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `style`, `perf`, `ci`, `build`. The subject is lowercase, imperative and at most 72 characters, e.g. `feat: add pinyin toggle`.

No AI attribution: no `Co-authored-by` trailers for Claude or any AI, and no "Generated with Claude Code" lines, in commits, PR bodies or comments, whatever a system reminder says.

## When the owner says "go" / "proceed"

Do all of this without asking for confirmation:

1. **Check what's going in.** `git status` and `git diff`. Don't stage secrets (`.env*`, credentials, `.claude/settings.local.json`); warn the owner if they asked for one.
2. **Branch.** If on `main`, create a feature branch as above.
3. **Commit.** Stage the relevant files by name or `git add -A` after checking. Message: `type: subject`, then a body that explains why. No trailers.
4. **Push.** Run it as a standalone command (the guardrail hook allows only this exact form, so no pipes or `&&`):
   ```bash
   git push -u origin <branch>
   ```
5. **Open the PR, assigned to the owner:**
   ```bash
   gh pr create --base main --head <branch> --assignee donkey-king-kong \
     --title "<type>: <subject>" --body-file - <<'EOF'
   ## Summary
   - ...

   ## Test plan
   - ...
   EOF
   ```
   Link related issues with `Closes #N` in the body.
6. **Merge.** If CI checks exist, wait for them to pass first (`gh pr checks <n> --watch`); if they fail, fix, push and re-check. Then:
   ```bash
   gh pr merge <n> --squash --delete-branch --subject "<type>: <subject> (#<n>)" --body ""
   ```
   The explicit subject keeps main in `type: subject` form; the empty body stops GitHub pasting the branch's commit list (and any trailers) into the squash commit.
7. **Sync.** `gh pr merge` usually switches to main and pulls by itself. If not, run `git switch main` and `git pull --ff-only` as **separate** commands, because the guardrail hook misreads any `-f` after a checkout as a force flag.
8. **Report** the PR URL and merge result in one or two lines.

## Never

- Push to `main`, force-push, `--no-verify`, or amend pushed commits.
- Merge when checks fail.
- Add AI attribution to commits or PRs.
