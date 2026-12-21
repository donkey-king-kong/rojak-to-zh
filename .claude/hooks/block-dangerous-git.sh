#!/bin/bash
# PreToolUse hook: block destructive git commands. Based on the
# git-guardrails-claude-code skill, extended for this repo.

INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

# "git" optionally followed by global options like -C <dir> or -c k=v
G='git([[:space:]]+-[Cc][[:space:]]+[^[:space:]]+)*[[:space:]]+'

DANGEROUS_PATTERNS=(
  "${G}push"                                  # any push
  "${G}reset[[:space:]].*--hard"              # reset --hard
  "${G}reset[[:space:]].*--merge"
  "${G}reset[[:space:]].*--keep"
  "${G}clean([[:space:]]|$)"                  # any clean (-f, -fd, -xdf...)
  "${G}branch[[:space:]].*(-D|--delete[[:space:]].*--force|-d[[:space:]].*-f)"
  "${G}checkout[[:space:]]+(--[[:space:]]+)?\.([[:space:]]|$)"
  "${G}checkout[[:space:]].*(-f|--force)"
  "${G}restore([[:space:]]|$)"
  "${G}stash[[:space:]]+(drop|clear)"
  "${G}rebase"
  "${G}filter-branch"
  "${G}filter-repo"
  "${G}reflog[[:space:]]+(expire|delete)"
  "${G}gc[[:space:]].*--prune"
  "${G}prune"
  "${G}update-ref[[:space:]]+-d"
  "${G}tag[[:space:]]+(-d|--delete)"
  "${G}worktree[[:space:]]+remove"
  "${G}rm[[:space:]].*(-r|--cached)"
  "${G}commit[[:space:]].*--amend"
  "--force-with-lease"
  "--no-verify"
)

# Exception (owner's PR workflow, see .claude/skills/pr): allow a plain,
# non-force push of a feature branch, as a standalone command only.
# Pushing main/master stays blocked; main changes only via merged PRs.
if echo "$COMMAND" | grep -qE '^git push( -u)? origin [A-Za-z0-9._/-]+$' \
   && ! echo "$COMMAND" | grep -qE 'origin (main|master|HEAD)$'; then
  exit 0
fi

for pattern in "${DANGEROUS_PATTERNS[@]}"; do
  if echo "$COMMAND" | grep -qE -- "$pattern"; then
    echo "BLOCKED: '$COMMAND' matches dangerous git pattern '$pattern'. The user has prevented you from doing this. Ask the user to run it themselves if it is really needed." >&2
    exit 2
  fi
done

exit 0
