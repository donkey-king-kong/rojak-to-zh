# 1. Natural code-mixing over full translation

Status: accepted (2026-12-21), amended by ADR-0011 (word lists)

## Context

The goal is Chinese that sounds like a real person wrote it. Real Chinese speakers, especially in Singapore and Malaysia but also in mainland tech and office settings, often keep some words in English: "app", "email", "deadline", "OK". If every word were forced into formal Chinese (应用程序, 电子邮件), the output would be correct but stiff, which is exactly the literal feel we want to avoid.

## Decision

The translator may keep English words when that is how a native speaker in the chosen target variety would naturally say it. Full translation is not a goal in itself.

## Consequences

- Kept English is valid output, and tests must not treat it as a failure.
- How much English to keep depends on the target variety (Singapore/Malaysia usually keeps more).
- In v1 the translator alone decides which words to keep, guided by the target variety. User-managed "always keep in English" / "always translate" lists are deferred: they need persistent storage, and good instructions should cover common cases like "app". Add them later only if testing shows repeated wrong choices.
