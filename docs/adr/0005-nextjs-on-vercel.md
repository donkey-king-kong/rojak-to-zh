# 5. Next.js on Vercel (for now)

Status: accepted (2026-12-21), may be revisited

## Context

v1 is a single-page web app with one server-side translate endpoint (ADR-0003) that must keep the API key and password server-side (ADR-0004). The owner wants low cost and minimal operations work.

## Decision

Build with Next.js (App Router, TypeScript) and deploy on Vercel's free tier, connected to the GitHub repo so pushes to `main` auto-deploy. Secrets (`LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, `APP_PASSWORD`) are set as Vercel environment variables.

## Consequences

- The translate endpoint is a Next.js route handler running as a serverless function.
- Serverless instances don't share memory, so an in-memory rate limit is only best-effort. That is acceptable for a single user because the provider spend cap (ADR-0004) is the real backstop. Move to a shared store (e.g. Upstash Redis) only if the site is opened to more people.
- Keep translation logic free of Vercel-specific APIs so switching hosts later is easy.
