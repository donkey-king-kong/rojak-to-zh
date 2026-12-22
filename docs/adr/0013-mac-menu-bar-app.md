# 13. A Mac menu bar app around the website

Status: accepted (2026-12-22). Amends ADR-0003.

## Context

The owner wants to reach the translator from any app on a MacBook without finding a browser tab. ADR-0003 kept other front ends out of v1.

## Decision

- A small native app (`mac/main.swift`, one file, no dependencies) adds a menu bar icon that drops down the live site in a web view. Control-Option-Z opens and closes it from any app.
- It contains no translation code. The site stays the only product, so features and fixes reach the app as soon as they are deployed.
- It is built on the Mac that uses it with `mac/build.sh --install` and signed for that Mac only. No Xcode, developer account or download is needed.

## Consequences

- The web view has its own storage: the password is entered once in the app, and its words and recent translations are separate from the browser's.
- It needs a connection, like the site. While closed, it reloads every 10 minutes unless there is typed text or a result.
- To give it to someone else, it would need a paid Apple developer account to sign and notarise it.
- CI runs on Linux and does not build it; run `mac/build.sh` after changing it.
