# 4. Protect the API key in a public repo

Status: accepted (2026-12-21)

## Context

The repo is open source (public on GitHub), and v1 is for the owner only. The app calls a paid LLM API (ADR-0002), and the deployed site's URL can be found by anyone. Two risks: the key leaking through the repo, and strangers using the deployed site to spend the owner's credit.

## Decision

1. **The key never enters the repo.** It is read from an environment variable (`LLM_API_KEY`, see ADR-0006). `.env` is in `.gitignore`; a committed `.env.example` lists variable names with empty values. Forks bring their own key.
2. **The key never reaches the browser.** Only the server-side translate endpoint uses it.
3. **Access password.** The deployed site requires a single shared password (`APP_PASSWORD` env var), checked server-side on every translate request. No accounts.
4. **Limits on the endpoint.** Reject source text over a maximum length (2,000 characters at first, 4,000 since 2026-12-22) and apply a simple rate limit (e.g. per IP per minute and per day).
5. **Hard spend cap at the provider.** Set a low monthly spend limit in the LLM provider's console. This is the final backstop if everything else fails.
6. **Secret scanning.** Enable GitHub secret scanning and push protection on the repo.

## Consequences

- If the password or URL leaks, damage is capped by the rate limit and the provider spend cap.
- Items 5 and 6 are manual steps for the owner, not code; HANDOFF.md must list them as a checklist.
- If the key is ever committed by mistake: revoke it at the provider immediately; deleting the commit is not enough.
