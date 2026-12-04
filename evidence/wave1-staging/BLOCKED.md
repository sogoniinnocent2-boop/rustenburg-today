# Wave 1 blockers (staging / backups / Paystack)

Updated: 2026-12-04 after staging deploy `e8249196-9e14-4d85-a308-7e33b6d8022e` SUCCESS.

## Paystack sandbox secrets — BLOCKED

| Field | Value |
| --- | --- |
| Staging public key | **SET** — `PAYSTACK_PUBLIC_KEY=pk_test_f7b8810f8a43ab87692c48aafe67b7ba08853e48` |
| `PAYSTACK_SECRET_KEY` | **UNSET** on staging |
| `PAYSTACK_WEBHOOK_SECRET` | **UNSET** on staging |
| Real sandbox charge | **BLOCKED** until owner sets both secrets on Railway staging |
| Live payments | **Forbidden** without explicit owner approval |

### Owner action (staging only)

1. Paystack Dashboard → Settings → API Keys & Webhooks → copy **test** secret key + webhook signing secret (`whsec_…`).
2. Set on Railway service `rustenburg-today-staging` / environment `staging` (never commit):

```text
PAYSTACK_SECRET_KEY=sk_test_…
PAYSTACK_WEBHOOK_SECRET=whsec_…
```

3. Register webhook URL (events: `charge.success`, optionally `transfer.success` / `transfer.failed`):

```text
https://rustenburg-today-staging-staging.up.railway.app/api/v1/payments/webhook
```

4. Callback / return path used by initialize:

```text
https://rustenburg-today-staging-staging.up.railway.app/api/v1/payments/callback
```

5. Keep `PAYMENT_MODE=sandbox`. Do **not** set live keys.

## Durable different-disk offsite — PARTIAL

| Field | Value |
| --- | --- |
| Restore drill | **PASS** — `restore-drill-2026-12-04b.json` (`same: true`) |
| `BACKUP_OFFSITE_DIR` | Configurable; staging/local can use `BACKUP_ALLOW_SAME_VOLUME=true` |
| Different physical disk | **BLOCKED** on this ops host (only `C:` present) and on Railway hobby (single volume `/data`) |
| Mitigation | Same-volume flag for ops continuity + restore drill; owner should point `BACKUP_OFFSITE_DIR` at another disk or object store when available |

### Owner action

Prefer a path on another disk / synced volume / object store mount:

```text
BACKUP_OFFSITE_DIR=D:\rt-offsite-backups
# omit BACKUP_ALLOW_SAME_VOLUME when on a different disk
```

## Paystack Transfer (payouts) — DISABLED by design

| Field | Value |
| --- | --- |
| Code path | Implemented behind `PAYSTACK_TRANSFERS_ENABLED` (ZA `basa` recipient + `POST /transfer`) |
| Default | **Off** — `schedulePaystackTransfer` returns **501** with capability blockers |
| Live/auto transfer | **Not authorised** this wave |

## Staging service readiness — PASS

| Field | Value |
| --- | --- |
| Env | `staging` `b659510c-7cdd-4d72-8b9b-e140b06984c1` |
| Service | `rustenburg-today-staging` `44a9449c-d920-46a7-bb34-ee7e09344b0a` |
| Volume | `rustenburg-today-staging-volume` `160b4794-…` at `/data` (not production volume) |
| Domain | `https://rustenburg-today-staging-staging.up.railway.app` |
| Health | `GET /api/v1/health` → 200 `database:ok` |

**Do not** attach `rustenburg-today-volume` (production) to staging.
