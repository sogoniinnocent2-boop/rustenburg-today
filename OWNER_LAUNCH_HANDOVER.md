# Rustenburg Today — Owner launch handover

**Company:** The Elite Crew (Pty) Ltd  
**Site:** https://www.rustenburgtoday.co.za  
**Where to set secrets:** Railway → production service → Variables  
**Never commit secrets to GitHub or paste them into chat.**

Software already treats missing credentials as safely disabled. After you set variables, redeploy or restart the service, then verify with the steps below (status endpoints never return secret values).

---

## A. Paystack (required for live/sandbox charges)

| Variable | Secret? | Purpose |
| --- | --- | --- |
| `PAYMENT_PROVIDER` | no | Set to `paystack` |
| `PAYMENT_MODE` | no | `sandbox` first; `live` only after sandbox proof |
| `PAYSTACK_SECRET_KEY` | **yes** | Server charges + legacy webhook HMAC |
| `PAYSTACK_WEBHOOK_SECRET` | **yes** | Modern `Paystack-Signature` (`whsec_…`) |
| `PAYSTACK_PUBLIC_KEY` or `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | public | Client/checkout public key |

**Obtain from:** Paystack Dashboard → Settings → API Keys & Webhooks.  
**Webhook URL:** `https://www.rustenburgtoday.co.za/api/v1/payments/webhook`  
**Callback:** existing `/api/v1/payments/callback` route (server verifies; browser redirect alone never marks paid).

**Verify without revealing secrets:**
1. `GET /api/v1/payments/provider-status` → `enabled: true`, `mode: sandbox|live`, keys “configured” flags true.
2. Admin → Payments readiness pills turn green.
3. Create an unpaid ticket/cart order → Pay with Paystack → complete sandbox charge → order becomes paid only after webhook/verify.
4. Replay the same webhook → no duplicate fulfilment.

**Blocks public commercial launch?** Yes for paid tickets/marketplace/ads. Browse/register/editorial still work while disabled.

---

## B. OAuth (Google / Apple / Facebook)

| Provider | Variables (all secret except IDs) |
| --- | --- |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Apple | `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` |
| Facebook | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` |

**Callback bases (exact paths already in app):**
- `/api/auth/google/callback`
- `/api/auth/apple/callback`
- `/api/auth/facebook/callback`

Prefix with `https://www.rustenburgtoday.co.za`.

**Behaviour today:** Unconfigured providers are hidden on sign-in — never shown as working. Email/password remains available.

**Verify:** Sign-in page only shows buttons for configured providers; complete one account link; logout/login; no secret leak in HTML.

**Blocks launch?** No for public browse; yes if you market social login as available.

See also `docs/OAUTH_SETUP.md`.

---

## C. Offsite backups

Directory offsite (required for Admin “Backup” button success):

| Variable | Purpose |
| --- | --- |
| `BACKUP_OFFSITE_DIR` | Absolute path **outside** `/data` (and preferably another volume) |
| `BACKUP_ALLOW_SAME_VOLUME` | Only `true` if you deliberately accept same-disk risk |

Optional S3/R2 mirror (after directory success):

| Variable | Purpose |
| --- | --- |
| `BACKUP_S3_BUCKET` | Bucket name |
| `BACKUP_S3_ACCESS_KEY` | Access key |
| `BACKUP_S3_SECRET_KEY` | Secret key |
| `BACKUP_S3_ENDPOINT` | e.g. R2 endpoint (omit for AWS) |
| `BACKUP_S3_REGION` | e.g. `auto` or `us-east-1` |
| `BACKUP_S3_PREFIX` | Optional prefix (default `rustenburg-backups/`) |

**Verify:** Admin → Backup status shows healthy + age; trigger Backup; confirm offsite file exists; run isolated restore tooling in a non-production folder (never restore over live `/data`).

**Blocks launch?** Strongly recommended before public traffic; site can run but disaster recovery is incomplete without it.

---

## D. Editorial + department staffing

| Need | Owner action |
| --- | --- |
| Homepage main story | Editor selects published original article via admin CMS / main editorial tools |
| News, events, businesses, jobs, property, marketplace | Publish real records — empty states are honest until then |
| 32 desks | Admin → Departments: create staff **or** “Assign all desks” to a trusted editor login |
| Missing staff ≠ broken auth | Desks without editors simply cannot publish until assigned |

---

## E. Smoke checklist after configuring Railway

1. `GET /api/v1/health` → `database: ok`, user count unchanged.  
2. `GET /api/v1/payments/provider-status` → matches expected mode.  
3. `/en/auth/sign-in` → Welcome Back, animated logo, no secret strings.  
4. `/en/my` `/en/cart` `/en/admin` → 307 to sign-in when logged out.  
5. Sandbox payment journey (if Paystack set).  
6. One department publish after staff assignment.
