# Rustenburg Today — Master completion checklist

**Baseline production:** Wave 1 @ `8e1b2df` / Railway `825fcfd4`  
**Wave 3/4 GitHub main:** advancing (see `git log`)  
**Latest verified Railway deploy:** `211b7885` SUCCESS (pre–Wave 4 commits)  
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
| Paystack code + safe-disabled | TESTED | Existing paystack suite; live charges BLOCKED on Railway secrets |
| OAuth gated + account linking | TESTED | `tests/oauth.test.ts`; credentials BLOCKED |
| Backup status + isolated restore | TESTED | `backupPlatformStatus`, `restoreBackupIsolated`, admin panel; `BACKUP_*` BLOCKED |
| Optional S3 mirror after directory backup | DONE | `backupAction` uploads when `BACKUP_S3_*` set |
| Admin finance honesty | DONE | Verified `payments.status='verified'` sum only |
| Editorial readiness probe | DONE | `docs/EDITORIAL_READINESS.md` + `scripts/editorial-readiness.mjs` |
| Owner handover | DONE | `OWNER_LAUNCH_HANDOVER.md` |
| 32-desk isolation | TESTED | Prior department suite (manageableSections=32) |
| Production Wave 4 deploy | TODO | After tests + push |

## Owner blockers (launch dependencies)

1. Paystack Railway vars — see `OWNER_LAUNCH_HANDOVER.md` §A  
2. OAuth provider apps — §B  
3. `BACKUP_OFFSITE_DIR` (+ optional `BACKUP_S3_*`) — §C  
4. Real editorial content + department staff assignments — §D  
