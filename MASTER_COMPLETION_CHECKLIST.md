# Rustenburg Today — Master completion checklist

**Baseline production (pre–Wave 4):** GitHub `main @ f45df6d` / Railway `211b7885`  
**Visible transform + hubs GitHub main:** advancing (see `git log`)  
**Latest verified Railway deploy:** update after each ship  
**Database:** users preserved via `/api/v1/health`  
**Tests:** run `npm test` — do not restate stale counts  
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
| Production smoke | VERIFIED | users preserved; payments disabled honestly |

## Wave 4 — Launch readiness

| Item | Status | Evidence |
| --- | --- | --- |
| Paystack initialize / webhook / idempotency | TESTED | Safe-disabled until Railway secrets |
| PaymentGateNotice (public-safe) | VERIFIED | No env-name dumps on visitor pages |
| OAuth gated + public-origin redirects | VERIFIED | Prod redirects to site origin |
| Backup isolate restore | TESTED | `restoreBackupIsolated` |
| Owner handover | DONE | `OWNER_LAUNCH_HANDOVER.md` |

## Visible website + city hubs

| Item | Status | Evidence |
| --- | --- | --- |
| Homepage editorial + city trade spotlights | VERIFIED | `evidence/visual-transform/` |
| City pulse (business week / events / notices / offers) | DONE | Homepage; featured business only when `featured=1` |
| Opportunities hub | DONE | `/opportunities` |
| Community calendar | DONE | `/calendar` |
| Weekend guide | DONE | `/weekend` |
| Admin Readiness desk | DONE | Admin → Readiness (`platformReadiness`) |
| Platform readiness tests | TESTED | `tests/platform-readiness.test.ts` |

## Owner blockers (launch dependencies)

1. Paystack Railway vars — `OWNER_LAUNCH_HANDOVER.md` §A  
2. OAuth provider apps — §B  
3. `BACKUP_OFFSITE_DIR` (+ optional `BACKUP_S3_*`) — §C  
4. Real editorial content + department staff assignments — Admin → Readiness  
