# Canonical test command

**Command (Wave 1 / PR #1):**

```bash
npm test
```

which runs:

```bash
tsx --test tests/**/*.test.ts
```

## Scope

- Every file matching `tests/**/*.test.ts` under the repo root (recursive glob via `tsx --test`).
- As of this document, that is the **entire** unit/integration Node test suite — no separate Vitest/Jest project.
- The suite covers server domains (auth, payments/Paystack, commerce, tickets, education, finance, desks, departments, SafeTrack, OAuth honesty, browser-journey *service* tests, etc.).

## What it is not

- Not a Playwright/Cypress browser suite against staging.
- Not a live Paystack Dashboard webhook delivery proof (that needs Railway secrets + a public URL).
- Not production smoke (`scripts/wave1-integration-smoke.mjs` is separate).

## Reporting

When quoting results, always include:

1. The exact command (`npm test` / `tsx --test tests/**/*.test.ts`)
2. Tip commit SHA
3. `tests` / `pass` / `fail` counts from the runner summary

Do not mix counts from ad-hoc file subsets with the canonical total without saying so.

Staging Paystack readiness (no secrets printed):

```bash
node scripts/staging-paystack-probe.mjs
```
