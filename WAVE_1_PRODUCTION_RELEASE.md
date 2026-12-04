# Wave 1 production release report

**Date:** 2026-12-04  
**Branch:** `platform-completion/wave1` → `main`  
**Public URL:** https://www.rustenburgtoday.co.za

## Pre-release verification

| Check | Result |
| --- | --- |
| `npm test` | **150/150 PASS** |
| `npm run typecheck` | **PASS** (fixed duplicate `listNotifications` import) |
| `npm run build` | **PASS** |
| Production Paystack secrets | **Not set** — payments remain disabled |
| `PAYSTACK_TRANSFERS_ENABLED` | **Not set** — Transfer API stays closed |
| `SEED_DEMO` | `false` |
| Persistent volume | `/data` retained |

## Shipping in this release

Surfaces previously 404 on production that this branch adds:

- `/[locale]/my` — My Rustenburg hub
- `/[locale]/cart` — marketplace cart
- `/[locale]/education` (+ schools, games, careers)
- Finance/payout admin tooling, Paystack webhook hardening (still gated on secrets)
- Property viewing owner responses, unpaid campaign Paystack CTA wiring
- Family slot usage UI, tourism/health empty CTAs
- Additive migrations `0023`–`0037` (safe, idempotent)

## Auth honesty fix in this tip

Unconfigured Google / Apple / Facebook buttons no longer render on public sign-in/sign-up with server credential messages. Email/password remains the public path until OAuth apps are configured.

## Explicitly still blocked (owner credentials)

1. `PAYSTACK_SECRET_KEY` + `PAYSTACK_WEBHOOK_SECRET` for sandbox charge proof
2. OAuth app credentials (Google / Apple / Facebook)
3. Durable off-site backup disk / `BACKUP_S3_*`
4. Editorial content fill for empty verticals (businesses, jobs, events, marketplace)

## Deploy notes

- Do **not** delete the Railway volume.
- Do **not** invent live payment success.
- After deploy, smoke: `/api/v1/health`, `/en`, `/en/my` (auth gate), `/en/education`, `/en/cart` (auth gate), `/en/auth/sign-in` (no OAuth config leak), `/en/admin` (auth gate).
