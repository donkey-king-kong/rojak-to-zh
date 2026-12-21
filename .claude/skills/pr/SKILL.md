---
name: pr
description: Ship work through a feature branch and pull request. Use when the owner says "go", "proceed", "ship it", "commit", or asks to open/merge a PR. Commits, pushes the feature branch, opens a PR assigned to donkey-king-kong, and merges it into main.
---

# PR workflow

Never commit or push directly to `main`. All work lands through a PR.

## Before starting new work

If on `main`, create a feature branch first:

```bash
git checkout main
git pull --ff-only
git checkout -b <type>/<short-slug>   # type: feat | fix | chore | docs | refactor | test
```

## When the owner says "go" / "proceed"

Do all of this without asking for confirmation:

1. **Check what's going in.** `git status` and `git diff`. Don't stage secrets (`.env*`, credentials, `.claude/settings.local.json`); warn the owner if they asked for one.
2. **Branch.** If on `main`, create a feature branch as above.
3. **Commit.** Stage the relevant files by name or `git add -A` after checking. Message: imperative subject ≤ 72 chars, a body that explains why, and the attribution trailer from the session's system reminder.
4. **Push.** Run it as a standalone command (the guardrail hook allows only this form):
   ```bash
   git push -u origin <branch>
   ```
5. **Open the PR, assigned to the owner:**
   ```bash
   gh pr create --base main --head <branch> --assignee donkey-king-kong \
     --title "<subject>" --body-file - <<'EOF'
   ## Summary
   - ...

   ## Test plan
   - ...

   🤖 Generated with [Claude Code](https://claude.com/claude-code)
   EOF
   ```
   Link related issues with `Closes #N` in the body.
6. **Merge.** If CI checks exist, wait for them to pass first (`gh pr checks <n> --watch`); if they fail, fix, push and re-check. Then:
   ```bash
   gh pr merge <n> --squash --delete-branch
   ```
7. **Sync.** `gh pr merge` usually switches to main and pulls by itself. If not, run `git checkout main` and `git pull --ff-only` as **separate** commands, because the guardrail hook misreads `--ff-only` after `checkout` as a force flag.
8. **Report** the PR URL and merge result in one or two lines.

## Never

- Push to `main`, force-push, `--no-verify`, or amend pushed commits.
- Merge when checks fail.
