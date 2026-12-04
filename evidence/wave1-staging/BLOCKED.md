# Wave 1 blockers (staging / backups / Paystack)

Updated: 2026-12-04 (post `f8da11c` + callback/public-origin fix in progress).

## Paystack sandbox secrets — BLOCKED

| Field | Value |
| --- | --- |
| Staging public key | **SET** |
| `PAYSTACK_SECRET_KEY` | **MISSING** on Railway staging (CLI probe) |
| `PAYSTACK_WEBHOOK_SECRET` | **MISSING** on Railway staging (CLI probe) |
| Real sandbox charge | **BLOCKED** until owner sets both secrets |
| Live payments | **Forbidden** without explicit owner approval |

Webhook probe without secrets returns **503** (honest).  
Safe status endpoint after deploy: `GET /api/v1/payments/provider-status` (booleans only).

### Owner action (staging only)

1. Set on Railway `rustenburg-today-staging` / `staging`:

```text
PAYSTACK_SECRET_KEY=sk_test_…
PAYSTACK_WEBHOOK_SECRET=whsec_…
```

2. Register Test Mode webhook + callback:

```text
https://rustenburg-today-staging-staging.up.railway.app/api/v1/payments/webhook
https://rustenburg-today-staging-staging.up.railway.app/api/v1/payments/callback
```

3. Keep `PAYMENT_MODE=sandbox`. Do **not** set live keys. Keep `PAYSTACK_TRANSFERS_ENABLED=false`.

## Durable object-store / second-disk offsite — BLOCKED (ops host)

| Field | Value |
| --- | --- |
| Restore drill | **PASS** (same-volume disposable) |
| Second physical disk on ops host | **NONE** (C: only) |
| Object store (`BACKUP_S3_*`) | Code path ready in `src/server/backup-s3.ts` + `npm run backup` — **credentials unset** |

Owner: create R2/S3 bucket and set `BACKUP_S3_*` on the backup runner (and optionally staging).

## Authenticated browser E2E — BLOCKED on bootstrap password

Use privately (never commit):

```text
STAGING_ADMIN_EMAIL=…
STAGING_ADMIN_PASSWORD=…   # from /data/bootstrap-admin.txt on the staging volume
BASE_URL=https://rustenburg-today-staging-staging.up.railway.app
node scripts/staging-auth-journey.mjs
```

## Callback host bug (fixed in pending commit)

Pre-fix staging returned `Location: https://localhost:8080/en/payments/return…` because Railway `request.url` is internal. Fix: prefer `NEXT_PUBLIC_SITE_URL` / forwarded host via `publicSiteOrigin`.

## Transfers

`PAYSTACK_TRANSFERS_ENABLED=false` — `schedulePaystackTransfer` stays **501** until authorised.
