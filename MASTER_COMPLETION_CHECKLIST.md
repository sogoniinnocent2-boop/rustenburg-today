# Rustenburg Today — Master completion checklist

**Baseline production (pre–Wave 4):** GitHub `main @ f45df6d` / Railway `211b7885`  
**Wave 4 GitHub main:** `beef59e`  
**Latest verified Railway deploy:** `7b082e01` SUCCESS (2026-12-04; HEAD `beef59e`)  
**Database:** users=19 preserved (`/api/v1/health`)  
**Tests:** 182/182 passing  
**Rule:** Update status with evidence. Never mark VERIFIED without smoke proof.

Statuses: `TODO` · `IN_PROGRESS` · `DONE` · `TESTED` · `DEPLOYED` · `VERIFIED` · `BLOCKED`

## Wave 2 — Experience & auth

| Item | Status | Evidence |
| --- | --- | --- |
| Premium auth redesign | VERIFIED | Prod Welcome Back + animated logo |
| Account menu / design tokens / mega-menu / homepage | DONE | Prior Wave 2/3 |
| Private-route HTTP redirect | VERIFIED | Prod `307` → sign-in |
| Responsive matrix | TESTED | `tests/responsive-layout.test.ts` |

## Wave 3 — Platforms & ops

| Item | Status | Notes |
| --- | --- | --- |
| My / Admin dashboards | DONE | Real SQLite aggregates |
| Department UI + assign-all | DONE | Missing staff ≠ broken auth |
| Commerce catalogues | DONE | Honest empty states; unpaid until verified |
| E2E journeys 1–28 | TESTED | `tests/wave3-journeys.test.ts` |
| Production smoke | VERIFIED | users=19; payments disabled honestly |

## Wave 4 — Launch readiness

| Item | Status | Evidence |
| --- | --- | --- |
| Paystack initialize / webhook / idempotency | TESTED | `assertPaystackReady` uses `paymentProviderStatus().enabled`; invalid sig 401; duplicate idempotent; unpaid-until-verified test; live charge BLOCKED on Railway secrets |
| PaymentGateNotice + provider-status | DONE | Honest gated/enabled copy; `GET /api/v1/payments/provider-status` booleans only |
| OAuth hide unconfigured + state/callback | TESTED | `parseOAuthCallbackState`; providers hidden; `tests/oauth.test.ts`; live login BLOCKED |
| OAuth env docs | DONE | `docs/OAUTH_SETUP.md` exact names (Google / Apple / Facebook) |
| Backup status (admin, no secrets) | DONE | Dashboard Backup status via `backupPlatformStatus()` (no paths/keys) |
| Isolated restore-test | DONE | `restoreBackupIsolated` + `npm run backup:restore-test` — never touches prod `DATA_DIR` |
| Optional S3 mirror after directory backup | DONE | `backupAction` uploads when `BACKUP_S3_*` set |
| Backup tests | TESTED | `tests/operations.test.ts` (status sanitize + isolate + refuse live DB) |
| Admin finance honesty | DONE | Verified `payments.status='verified'` sum only |
| Editorial readiness probe | DONE | `docs/EDITORIAL_READINESS.md` + `scripts/editorial-readiness.mjs` |
| Owner handover | DONE | `OWNER_LAUNCH_HANDOVER.md` (Paystack / OAuth / BACKUP_S3 env names + verification) |
| 32-desk isolation | TESTED | Prior department suite (manageableSections=32) |
| Production Wave 4 deploy | VERIFIED | Railway `7b082e01` SUCCESS; smoke: health users=19; payments `provider:none`; private 307; Welcome Back auth; OAuth redirects use public origin |
| OAuth public-origin redirects | VERIFIED | Prod `/api/auth/{google,apple,facebook}` → `www.rustenburgtoday.co.za` (not localhost) |

## Owner blockers (launch dependencies)

1. Paystack Railway vars — see `OWNER_LAUNCH_HANDOVER.md` §A  
2. OAuth provider apps — §B  
3. `BACKUP_OFFSITE_DIR` (+ optional `BACKUP_S3_*`) — §C  
4. Real editorial content + department staff assignments — §D  
