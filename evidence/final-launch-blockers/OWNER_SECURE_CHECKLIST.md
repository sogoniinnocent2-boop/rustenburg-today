# Secure owner checklist — tip `705d781`

**Do not deploy this tip to production until you approve.**  
**Never paste secret values into chat, Git, screenshots of keys, or this file.**

Verified against implementation in `src/server/payments.ts`, `google.ts`, `apple.ts`, `facebook.ts`, `backup.ts`, `backup-s3.ts`, and API routes (2026-12-04).

---

## Status legend (use these words only)

| Label | Meaning |
| --- | --- |
| Code complete | Implementation exists and tests pass |
| Owner configuration complete | You have entered all required Railway / console settings |
| Sandbox verified | Real test-mode charge / OAuth / backup restore proven with evidence |
| Production verified | Same checks against live production after deploy |
| Launch-ready | All four blockers production-verified + editorial ops staffed |

---

## A. Railway — production service `rustenburg-today`

Enter values in Railway UI only. Check the box when done.

### Already present (do not rotate unless compromised)

- [x] `NEXT_PUBLIC_SITE_URL` = `https://www.rustenburgtoday.co.za`
- [x] `SESSION_SECRET` = present

### Paystack (Test Mode first)

| Railway variable | Enter | Source |
| --- | --- | --- |
| `PAYMENT_PROVIDER` | `paystack` | fixed string (keep `none` until keys are ready) |
| `PAYSTACK_SECRET_KEY` | `sk_test_…` | Paystack → API Keys (Test) |
| `PAYSTACK_PUBLIC_KEY` | `pk_test_…` | Paystack → API Keys (Test) |
| `PAYSTACK_WEBHOOK_SECRET` | `whsec_…` | Paystack → Webhooks signing secret |
| `PAYMENT_MODE` | `sandbox` | fixed until you authorise live |
| `PAYSTACK_TRANSFERS_ENABLED` | `false` or unset | keep Transfer off |

Optional alias for public key (code also accepts): `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` — prefer `PAYSTACK_PUBLIC_KEY`.

Not required for Paystack path: `PAYMENT_WEBHOOK_SECRET` (legacy non-Paystack sandbox webhook helper only).

- [ ] All Paystack Railway rows set (Test Mode)
- [ ] Paystack Dashboard webhook URL registered (below)
- [ ] After save + **your approved** redeploy: `GET /api/v1/payments/provider-status` shows enabled true, mode sandbox, both secret flags true, transfersEnabled false — **no key material in JSON**

### OAuth (add per provider when ready)

| Railway variable | Enter | Provider console |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | OAuth client id | Google Cloud |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret | Google Cloud |
| `APPLE_CLIENT_ID` | Services ID | Apple Developer |
| `APPLE_TEAM_ID` | Team ID | Apple Developer |
| `APPLE_KEY_ID` | Key ID | Apple Developer |
| `APPLE_PRIVATE_KEY` | `.p8` with `\n` newlines | Apple Developer |
| `FACEBOOK_APP_ID` | App ID | Meta |
| `FACEBOOK_APP_SECRET` | App secret | Meta |

Optional overrides (only if callback must differ from default; otherwise leave unset):

- `GOOGLE_CALLBACK_URL`
- `APPLE_CALLBACK_URL`
- `FACEBOOK_CALLBACK_URL`

- [ ] Google vars set (if launching Google)
- [ ] Apple all four vars set (if launching Apple)
- [ ] Facebook vars set (if launching Facebook)

### Backups (prefer ops runner, not only Railway `/data`)

| Railway / ops env variable | Enter |
| --- | --- |
| `BACKUP_OFFSITE_DIR` | Absolute path **outside** `DATA_DIR` |
| `BACKUP_ALLOW_SAME_VOLUME` | `true` only if no second disk (honest staging/ops) |
| `BACKUP_S3_ENDPOINT` | R2 endpoint or omit for AWS |
| `BACKUP_S3_REGION` | `auto` or AWS region |
| `BACKUP_S3_BUCKET` | private bucket name |
| `BACKUP_S3_ACCESS_KEY` | access key id |
| `BACKUP_S3_SECRET_KEY` | secret access key |
| `BACKUP_S3_PREFIX` | optional; default `rustenburg-backups/` |

- [ ] Offsite directory configured on ops runner
- [ ] S3/R2 credentials configured (recommended for durable DR)
- [ ] `npm run backup` then `npm run backup:restore-test` evidence saved

---

## B. Provider consoles — exact URLs

Production site origin: `https://www.rustenburgtoday.co.za`

### Paystack Dashboard (Test Mode)

| Setting | Exact value |
| --- | --- |
| Webhook URL | `https://www.rustenburgtoday.co.za/api/v1/payments/webhook` |
| Webhook alias (optional) | `https://www.rustenburgtoday.co.za/api/v1/payments/webhook/paystack` |
| Callback / success redirect base | `https://www.rustenburgtoday.co.za/api/v1/payments/callback` |

- [ ] Webhook registered in Test Mode
- [ ] Signing secret copied into Railway as `PAYSTACK_WEBHOOK_SECRET` (not printed here)

### Google Cloud Console

| Setting | Exact value |
| --- | --- |
| Authorised JavaScript origin | `https://www.rustenburgtoday.co.za` |
| Authorised redirect URI | `https://www.rustenburgtoday.co.za/api/auth/google/callback` |
| Scopes used by app | `openid`, `email`, `profile` |

Start URL (app): `/api/auth/google?locale=en`

- [ ] OAuth client created (Web application)
- [ ] Redirect URI exact match
- [ ] Consent screen ready for intended users

### Apple Developer

| Setting | Exact value |
| --- | --- |
| Return URL (Services ID) | `https://www.rustenburgtoday.co.za/api/auth/apple/callback` |
| Response mode (app) | `form_post` |

Start URL (app): `/api/auth/apple?locale=en`

- [ ] App ID + Services ID with Sign in with Apple
- [ ] Return URL exact match
- [ ] Sign in with Apple key created; Team ID + Key ID + `.p8` ready for Railway

### Meta (Facebook Login)

| Setting | Exact value |
| --- | --- |
| Valid OAuth Redirect URI | `https://www.rustenburgtoday.co.za/api/auth/facebook/callback` |
| Permissions requested by app | `email`, `public_profile` |

Start URL (app): `/api/auth/facebook?locale=en`

- [ ] Facebook Login product added
- [ ] Redirect URI exact match
- [ ] Privacy/terms URLs reachable for Meta review when required

---

## C. Staging note (already partially configured)

Staging currently has (presence only): `PAYMENT_PROVIDER=paystack`, `PAYMENT_MODE=sandbox`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_TRANSFERS_ENABLED=false`, `BACKUP_OFFSITE_DIR`, `BACKUP_ALLOW_SAME_VOLUME=true`.  
Still missing for sandbox charge: `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`.

You may finish staging secrets first for a safer sandbox proof before production.

---

## D. After configuration — verification order

1. **Do not** set live keys until sandbox matrix is green.  
2. Authorise engineering to deploy `705d781` (or newer) when you are ready.  
3. Recheck `provider-status` and OAuth button visibility.  
4. One Paystack Test Mode charge + webhook duplicate/invalid cases.  
5. One real Google/Apple/Facebook sign-in each (only for providers you configured).  
6. Ops backup + isolated restore evidence.  
7. Editorial staff publish one genuine article (no invented news).

Full narrative: `FINAL_OWNER_CONFIGURATION_GUIDE.md`.  
Proposals only: `docs/EDITORIAL_LAUNCH_PROPOSALS.md`.
