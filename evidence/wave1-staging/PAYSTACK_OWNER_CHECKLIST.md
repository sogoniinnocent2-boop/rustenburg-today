# Paystack staging owner checklist (Test Mode only)

Do **not** enable live payments or Transfer.

## Railway staging service vars

Set privately on `rustenburg-today-staging` / environment `staging`:

- `PAYSTACK_SECRET_KEY` = `sk_test_…`
- `PAYSTACK_WEBHOOK_SECRET` = `whsec_…`
- Keep `PAYMENT_MODE=sandbox`
- Keep `PAYSTACK_TRANSFERS_ENABLED=false`
- Keep `PAYSTACK_PUBLIC_KEY=pk_test_…`

## Paystack Dashboard (Test Mode)

- Callback / success URL base: `https://rustenburg-today-staging-staging.up.railway.app/api/v1/payments/callback`
- Webhook URL: `https://rustenburg-today-staging-staging.up.railway.app/api/v1/payments/webhook`
- Prefer modern `Paystack-Signature` with `whsec_` secret

## After secrets land

Agent will recheck (no secret values logged):

1. `GET /api/v1/payments/provider-status` → both secret flags true, `mode=sandbox`, `transfersEnabled=false`
2. `node scripts/staging-sandbox-charge.mjs` (or `railway run …`)
3. Webhook matrix: success / duplicate / invalid / failed / amount mismatch / currency
4. Ledger once + subscription entitlement

## Offsite backup (separate)

Set `BACKUP_S3_*` per `BACKUP_S3_SETUP.md` on an ops machine — not only on the Railway `/data` volume.
