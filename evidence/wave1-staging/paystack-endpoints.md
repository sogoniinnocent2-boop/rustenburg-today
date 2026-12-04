# Paystack callback & webhook endpoints (Wave 1)

**Tip when written:** see latest `platform-completion/wave1` commit.  
**Rule:** Do not claim live sandbox delivery PASS until a Dashboard “Send test webhook” or real charge hits these URLs with configured secrets.

## Paths implemented

| Role | Method | Path | Behaviour |
| --- | --- | --- | --- |
| Callback (browser return) | GET | `/api/v1/payments/callback` | 303 → `/{locale}/payments/return` preserving `reference` / `trxref` |
| Callback (UI) | GET | `/en/payments/return` | Calls Paystack **verify** API; never marks paid alone (`markedPaidByReturnPage: false`) |
| Webhook (canonical) | POST | `/api/v1/payments/webhook` | Raw body; Paystack if `Paystack-Signature` or `X-Paystack-Signature`; else sandbox `x-payment-signature` |
| Webhook (alias) | POST | `/api/v1/payments/webhook/paystack` | Always Paystack signature path |

## Dashboard paste values

Replace `{SITE}` with the staging or production origin from Railway `NEXT_PUBLIC_SITE_URL` (no trailing slash).

| Paystack field | Exact URL |
| --- | --- |
| **Callback URL** | `{SITE}/api/v1/payments/callback` |
| **Webhook URL** | `{SITE}/api/v1/payments/webhook` |

Production origin historically: `https://www.rustenburgtoday.co.za` — **only paste after wave1 is deployed to that host and secrets are set**. Staging has no public URL until a staging service instance exists.

## Railway variable names

| Variable | Credential | Notes |
| --- | --- | --- |
| `PAYMENT_PROVIDER` | `paystack` | Required to enable provider |
| `PAYSTACK_PUBLIC_KEY` | `pk_test_…` | Test public key (also documented in `.env.example`) |
| `PAYSTACK_SECRET_KEY` | `sk_test_…` | **Private** — owner sets in Railway only |
| `PAYSTACK_WEBHOOK_SECRET` | `whsec_…` | **Private** — Dashboard webhook signing secret for `Paystack-Signature` |
| `NEXT_PUBLIC_SITE_URL` | site origin | Used for absolute callback/webhook URLs |
| `payment_mode` (DB setting) | `sandbox` | Set via Admin → Finance (not an env var). Live needs type `LIVE` |

## Signature rules (implemented)

1. Prefer `Paystack-Signature`: HMAC-SHA512(`whsec_`, `` `${t}.` + rawBody ``), reject if `|now - t| > 300` (replay).
2. If modern header **absent**, accept `X-Paystack-Signature` / `x-paystack-signature` as HMAC-SHA512(secret key, raw body).
3. If modern header **present** but invalid → **401** (no legacy fallback).
4. Idempotency via `payment_webhook_events.provider_event_id` UNIQUE.

## Sandbox delivery status

| Check | Status |
| --- | --- |
| Unit: legacy + modern signatures, replay, idempotency | Covered in `tests/paystack.test.ts` |
| Live Paystack Dashboard delivery to a public URL | **BLOCKED** until owner sets Railway secrets + deploys wave1 to a reachable host and runs Send test webhook |
