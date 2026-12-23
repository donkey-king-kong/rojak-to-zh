# 15. An open page notices a new version

Status: accepted (2026-12-23). Amends ADR-0007.

## Context

A tab left open keeps running the version it loaded. The owner was caught twice by an old page that lacked a feature already deployed.

## Decision

- The build writes the Git commit into the page and into `GET /api/version`, a static, public route. On coming back to the tab, the page compares the two, at most every 10 seconds.
- If they differ and nothing is typed, shown or running, the page reloads by itself. Otherwise it shows a "New version, refresh" button; during a translation the button waits.
- The button carries the typed text, context note, tone and language correction over the refresh in `sessionStorage`, and removes them once loaded. A result is not carried over; it is in the recent translations (ADR-0010).
- The page reloads itself only once per version and tab. If that still brings the old page, it shows the button, so it can't loop.

## Consequences

- A failed check does nothing. Outside Vercel there is no commit, so the check is off.
- It relies on Vercel exposing its system environment variables (`VERCEL_GIT_COMMIT_SHA`) to the build. If that is switched off, `/api/version` returns `null` and pages stop noticing.
- Every deployment counts as new, even one that only changes docs.
- A page loaded before this shipped needs one manual refresh.
