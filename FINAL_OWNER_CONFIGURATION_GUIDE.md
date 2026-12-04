# Final owner configuration guide

**Company:** The Elite Crew (Pty) Ltd  
**Production:** https://www.rustenburgtoday.co.za  
**Rule:** Never paste secret values into chat, Git, or this file. Set secrets only in Railway (or a sealed vault).

This guide covers the four launch blockers only. Code paths already exist; your job is credentials, console setup, and real editorial work.

**Printable checkbox sheet (no secrets):** `evidence/final-launch-blockers/OWNER_SECURE_CHECKLIST.md`  
**Staff publishing steps:** `docs/EDITORIAL_LAUNCH_CHECKLIST.md`  
**Tip:** `705d781` — do not deploy to production until you approve.

---

## Section A — Paystack

### Where to obtain credentials

1. Sign in at [Paystack Dashboard](https://dashboard.paystack.com/).
2. Stay in **Test Mode** until sandbox is proven.
3. Settings → API Keys & Webhooks.

### Exact Railway variable names (production service)

| Variable | Value |
| --- | --- |
| `PAYMENT_PROVIDER` | `paystack` (leave `none` until keys are set) |
| `PAYSTACK_SECRET_KEY` | `sk_test_…` (sandbox) — later `sk_live_…` only after your approval |
| `PAYSTACK_PUBLIC_KEY` | `pk_test_…` (or `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`) |
| `PAYSTACK_WEBHOOK_SECRET` | Dashboard webhook signing secret `whsec_…` |
| `PAYMENT_MODE` | `sandbox` first; `live` only after written approval |
| `PAYSTACK_TRANSFERS_ENABLED` | leave unset / `false` |
| `NEXT_PUBLIC_SITE_URL` | `https://www.rustenburgtoday.co.za` |

Also keep Admin → Finance desk `payment_mode` aligned when `PAYMENT_MODE` is unset.

### URLs to register in Paystack (Test Mode)

- Webhook: `https://www.rustenburgtoday.co.za/api/v1/payments/webhook`
- Alias: `https://www.rustenburgtoday.co.za/api/v1/payments/webhook/paystack`
- Browser callback: `https://www.rustenburgtoday.co.za/api/v1/payments/callback`

### Sandbox verification (after Railway vars are saved and redeployed)

1. Open `https://www.rustenburgtoday.co.za/api/v1/payments/provider-status`  
   Expect: `provider:"paystack"`, `enabled:true`, `mode:"sandbox"`, both secret flags `true`, `transfersEnabled:false`. Response must never show key values.
2. Sign in as admin → Admin → Finance / Payments readiness pills match those booleans.
3. Create an unpaid plan/order/ticket → confirm status stays **unpaid** before any webhook.
4. Complete one Paystack test-card charge → webhook or verify path flips to **verified/paid**.
5. Replay the same webhook → status `duplicate` (ledger once).
6. Send a bad signature → `401`. Failed/cancelled charges must not create revenue.

Ops helper (staging or local with secrets injected, never logged):

```bash
railway run --service rustenburg-today --environment production -- node scripts/staging-sandbox-charge.mjs
```

(Set `BASE_URL=https://www.rustenburgtoday.co.za` when targeting production sandbox.)

### How to authorise live mode (owner only)

1. Confirm sandbox matrix above is green in `evidence/final-launch-blockers/`.
2. Switch Paystack Dashboard to Live keys.
3. Set Railway: `PAYSTACK_SECRET_KEY=sk_live_…`, `PAYSTACK_PUBLIC_KEY=pk_live_…`, `PAYMENT_MODE=live`, new live webhook `whsec_`.
4. Redeploy. Recheck `provider-status` → `mode:"live"`.
5. Rollback: set `PAYMENT_PROVIDER=none` or `PAYMENT_MODE=sandbox` with test keys and redeploy.

**Do not enable Transfer** (`PAYSTACK_TRANSFERS_ENABLED`) without a separate written approval.

---

## Section B — OAuth (Google, Apple, Facebook)

Buttons stay **hidden** until credentials exist. Start URLs redirect with “not configured” if hit directly.

Shared:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `https://www.rustenburgtoday.co.za` |
| `SESSION_SECRET` | already set — keep |

### Google

| Item | Value |
| --- | --- |
| Portal | [Google Cloud Console](https://console.cloud.google.com/apis/credentials) |
| Callback | `https://www.rustenburgtoday.co.za/api/auth/google/callback` |
| Vars | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Optional | `GOOGLE_CALLBACK_URL` (defaults to callback above) |
| Scopes | `openid email profile` |
| Origins | `https://www.rustenburgtoday.co.za` |

### Apple

| Item | Value |
| --- | --- |
| Portal | [Apple Developer](https://developer.apple.com/account/resources/identifiers/list) |
| Callback | `https://www.rustenburgtoday.co.za/api/auth/apple/callback` |
| Vars | `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` |
| Optional | `APPLE_CALLBACK_URL` |
| Notes | Services ID as client id; `.p8` key with newlines as `\n` in Railway. All four vars required. Returning users may omit email — app matches on Apple `sub`. |

### Facebook

| Item | Value |
| --- | --- |
| Portal | [Meta Developers](https://developers.facebook.com/apps/) |
| Callback | `https://www.rustenburgtoday.co.za/api/auth/facebook/callback` |
| Vars | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` |
| Optional | `FACEBOOK_CALLBACK_URL` |
| Notes | Request `email,public_profile`. If Facebook omits email, the finish-profile form collects it. |

### Testing after each provider is configured

1. `/en/auth/sign-in` shows only that provider’s button (plus email/password).
2. First-time sign-in → finish DOB/terms at `/en/auth/google-profile`.
3. Second sign-in returns to the same account.
4. Cancel / bad `state` → clear error, no session.
5. Password account → Account → Security → Link Google/Apple/Facebook (password confirm). Email-only never auto-merges.
6. Disable safely: remove that provider’s Railway vars and redeploy — button disappears.

Details also in `docs/OAUTH_SETUP.md`.

---

## Section C — Offsite backups

### Exact variable names

| Variable | Required | Notes |
| --- | --- | --- |
| `BACKUP_OFFSITE_DIR` | yes for successful backup | Directory **outside** `DATA_DIR` |
| `BACKUP_ALLOW_SAME_VOLUME` | staging only | `true` only when no second disk |
| `BACKUP_S3_ENDPOINT` | optional | R2: `https://<account>.r2.cloudflarestorage.com` |
| `BACKUP_S3_REGION` | optional | `auto` or `us-east-1` |
| `BACKUP_S3_BUCKET` | for S3/R2 | bucket name |
| `BACKUP_S3_ACCESS_KEY` | for S3/R2 | access key id |
| `BACKUP_S3_SECRET_KEY` | for S3/R2 | secret — never log |
| `BACKUP_S3_PREFIX` | optional | default `rustenburg-backups/` |

Recommended: run backups from an **ops machine** (or cron worker) with `DATA_DIR` pointed at a sync of production data **or** SSH/volume mount — not only same-volume on Railway `/data`.

Cloudflare R2 / AWS S3: create a private bucket; grant the key PutObject only on the prefix; enable object lock / versioning if available.

### Commands

```bash
npm run backup
npm run backup:check
npm run backup:restore-test
# or: npm run backup:restore-test -- path\to\offsite\rustenburg-….db
```

Windows daily schedule: `scripts/schedule-backup.ps1` (02:10 → `scripts/run-backup.cmd`).

### Verify

1. Admin → Readiness / Dashboard backup pills: latest ok, offsite configured, S3 configured flags — **no paths or secrets**.
2. Restore-test JSON must show `touchedLiveDataDir: false` and `integrity: "ok"`.
3. Never restore over live production `DATA_DIR` during drills.

---

## Section D — Editorial content

### Sign-in and desks

1. Sign in at `/en/auth/sign-in` with an account that has `editor` or `administrator` (or a department assignment).
2. Admin → **Content** (`/en/admin/cms`) — create/edit drafts, upload photographs, categories, schedule.
3. Admin → **Editorial planner** (`/en/admin/planner`) — drafts, in review, scheduled, published, upcoming events, open notices.
4. Admin → **Wire review** — discovered/wire items.
5. Admin → **Main story** — choose the homepage hero (original published articles only).
6. Admin → **Departments** — assign the 32 desks to real staff later (do not invent identities).
7. Public submission centre: `/en/submit` · Contributor tracker: `/en/my/submissions`.

### Publish path (authorised editor)

1. Create article → save draft.  
2. Submit for review.  
3. Approve / request changes / publish or schedule.  
4. Select Main story when ready.  
5. City Pulse cards only show **published** businesses (featured), events, notices, deals — empty means no approved records yet.

### Launch content plan (proposals only — not published facts)

See `docs/EDITORIAL_LAUNCH_PROPOSALS.md` for suggested headlines, sources to confirm, and photo needs. Do not publish until a real reporter confirms each item.

### Onboarding checklist for staff

1. Sign in → Admin or Department desk.  
2. Content → New article → title, summary, body, category, image + alt text.  
3. Save draft → Submit for review.  
4. Editor with `articles.publish` approves/publishes.  
5. Main story desk features the homepage piece.  
6. Monitor Admin → Readiness and analytics; unpublish from CMS if needed.

---

## Current production honesty (as of last engineering check)

| Area | Status |
| --- | --- |
| Paystack | Production `PAYMENT_PROVIDER=none`. Staging named paystack + public key + sandbox mode, but **secret + webhook secret still unset** |
| OAuth | Google/Apple/Facebook vars unset on production — buttons hidden |
| Backups | Ops isolated backup+restore proven (`evidence/final-launch-blockers/ops-backup-restore.json`). Production Railway has no `BACKUP_*`; S3 unset |
| Editorial | Workflows live; proposals only in `docs/EDITORIAL_LAUNCH_PROPOSALS.md` — no invented news |

Parent agent deploys tip `705d781` through Railway **only when you explicitly authorise**.
