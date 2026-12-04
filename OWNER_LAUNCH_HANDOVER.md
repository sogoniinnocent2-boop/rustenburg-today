# Owner launch handover — Wave 4 (Paystack / OAuth / Backups)

**Canonical owner steps:** see **`FINAL_OWNER_CONFIGURATION_GUIDE.md`** (Paystack · OAuth · Backups · Editorial).  
**Evidence matrix:** `evidence/final-launch-blockers/COMPLETION_MATRIX.md`

**Baseline:** production Railway `048a4a56` on `main` (post-`d9950ab`)  
**Rule:** Never paste secret values into chat, Git, or this file. Set secrets only in Railway (or a sealed ops vault).

Current production honesty (until owner secrets land):

- `PAYMENT_PROVIDER=none` → checkout gated; orders/tickets/campaigns/subscriptions stay **unpaid** until a verified Paystack charge.
- OAuth Google / Apple / Facebook buttons **hidden** while credentials are missing.
- `BACKUP_S3_*` unset → directory offsite still required via `BACKUP_OFFSITE_DIR`; S3/R2 mirror is optional.

---

## §A. Paystack — exact env names

| Variable | Required | Notes |
| --- | --- | --- |
| `PAYMENT_PROVIDER` | yes | Must be `paystack` (not `none`) |
| `PAYSTACK_SECRET_KEY` | yes | `sk_test_…` for sandbox / `sk_live_…` for live |
| `PAYSTACK_PUBLIC_KEY` | recommended | Or `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` |
| `PAYSTACK_WEBHOOK_SECRET` | yes for modern webhooks | Dashboard `whsec_…` signing secret |
| `PAYMENT_MODE` | recommended | `sandbox` or `live` (overrides admin desk `payment_mode`) |
| `PAYSTACK_TRANSFERS_ENABLED` | leave unset | Keep off until owner authorises Transfer tests |

Also keep admin desk `payment_mode` = `sandbox` or `live` when `PAYMENT_MODE` is unset.

### Paystack URLs

- Webhook (POST, raw body): `{NEXT_PUBLIC_SITE_URL}/api/v1/payments/webhook`
- Alias: `{NEXT_PUBLIC_SITE_URL}/api/v1/payments/webhook/paystack`
- Browser callback: `{NEXT_PUBLIC_SITE_URL}/api/v1/payments/callback` → `/{locale}/payments/return` (verifies via API — never invents paid)

### Verification steps (no secrets in output)

1. `GET /api/v1/payments/provider-status` → `provider: "paystack"`, `enabled: true` only when secret + sandbox|live; response must contain **booleans only** (no `sk_` / `whsec_` values).
2. Admin → Dashboard → **Payments readiness** pills match the same booleans; **PaymentGateNotice** on cart/plans/account explains gated vs sandbox/live honestly.
3. Create an unpaid order → confirm `payment_status=unpaid` before any webhook.
4. Sandbox charge → webhook or verify path → only then `paid` / `verified`. Duplicate webhook → `duplicate` (idempotent). Invalid signature → `401`.
5. Transfer stays disabled (`transfersEnabled: false`) until explicitly authorised.

---

## §B. OAuth — exact env names

See also `docs/OAUTH_SETUP.md`.

| Variable | Provider |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | all (callback base) |
| `SESSION_SECRET` | sessions |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google |
| `APPLE_CLIENT_ID` / `APPLE_TEAM_ID` / `APPLE_KEY_ID` / `APPLE_PRIVATE_KEY` | Apple (all four) |
| `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET` | Facebook |

Callbacks:

- `{SITE}/api/auth/google/callback`
- `{SITE}/api/auth/apple/callback`
- `{SITE}/api/auth/facebook/callback`

### Verification steps

1. With vars unset → `/en/auth/sign-in` shows email/password only (no Google/Apple/Facebook buttons).
2. Hitting `/api/auth/google` (etc.) redirects with “not configured”.
3. After setting one provider’s vars → only that button appears; start sets httpOnly state cookie; forged/mismatched `state` is rejected.
4. Live provider login remains **BLOCKED** until console credentials + provider approval exist — do not invent success in UI.

---

## §C. Backups — exact env names

| Variable | Required | Notes |
| --- | --- | --- |
| `BACKUP_OFFSITE_DIR` | yes for successful `npm run backup` | Directory **outside** `DATA_DIR` |
| `BACKUP_ALLOW_SAME_VOLUME` | staging only | `true` only when no second disk exists |
| `BACKUP_S3_ENDPOINT` | optional | e.g. R2 `https://<account>.r2.cloudflarestorage.com`; omit for AWS |
| `BACKUP_S3_REGION` | optional | `auto` or `us-east-1` |
| `BACKUP_S3_BUCKET` | for S3 mirror | Bucket name |
| `BACKUP_S3_ACCESS_KEY` | for S3 mirror | Access key id |
| `BACKUP_S3_SECRET_KEY` | for S3 mirror | Secret (never log) |
| `BACKUP_S3_PREFIX` | optional | Default `rustenburg-backups/` |

### Verification steps

1. Admin → Dashboard → **Backup status** shows latest success/fail reason, age hours, offsite/S3 configured flags — **no** absolute paths or credentials.
2. Ops: `npm run backup` then `npm run backup:check`.
3. Isolated restore (never touches production `DATA_DIR`): `npm run backup:restore-test`  
   Or: `npm run backup:restore-test -- path\to\offsite\rustenburg-….db`
4. Confirm restore-test JSON has `touchedLiveDataDir: false` and `integrity: "ok"`.

---

## §D. Remaining owner blockers

1. Set Paystack Railway secrets + `PAYMENT_PROVIDER=paystack` + `PAYMENT_MODE=sandbox`, then run one sandbox charge.
2. Set OAuth provider credentials (Google and/or Apple and/or Facebook) after console setup.
3. Set `BACKUP_OFFSITE_DIR` (+ optional `BACKUP_S3_*`) on the backup runner / Railway ops path.
4. Editorial content fill + remaining department staff accounts (Admin → Departments provisioning UI is ready — do not invent staff identities).
5. Approve real business claims and role requests from Admin → Dashboard queues after genuine evidence arrives.
6. Set commercial package prices only when ready — the platform must not invent prices or mark unpaid checkout as paid.

### Contributor ecosystem (shipped in code)

- Public submission centre: `/{locale}/submit`
- Contributor tracker: `/{locale}/my/submissions`
- Business claim form: on each published business page → Admin queue “Business claims”
- Migration: `0011_business_claims` (additive; does not reset production data)

After Railway deploy, verify those three routes load and that Admin → Readiness shows live pending submission / claim counts (zeros are honest when empty).

Parent agent deploys through the existing Railway workflow when that step is authorised.

---

## Visible public transform (shipped)

**Git:** `17b4df5` · **Railway:** `048a4a56`

Homepage/nav and catalogue polish (business profile layout, search filters and empty states, services toolbar, business “Grow” panel) shipped in that deploy. No database reset — additive reads only (e.g. `business_images`, published deals by `business_id`). Later UI-only passes should keep the same honesty rules: no invented listings, prices, or paid status.
