# Wave 1 — Railway staging environment

**Created:** 2026-12-04  
**Command:** `railway environment new staging --json` (no `--duplicate production`)  
**Result:** Environment created successfully.

| Field | Value |
| --- | --- |
| Environment name | `staging` |
| Environment ID | `b659510c-7cdd-4d72-8b9b-e140b06984c1` |
| Project | `rustenburg-today` (`0ef0c480-c15e-41f3-8bc7-c9c0222070d8`) |
| Service name | `rustenburg-today` |
| Service ID | `6bcf2c6e-6bfa-43cc-b7fc-0f5b1e3d4029` |
| CLI after create | Relinked to **production** (`railway environment link production` + service link) |

## Critical constraint

**Do NOT attach the production volume (`rustenburg-today-volume`) to staging.**  
Staging must use a **new empty volume** so production SQLite / uploads are never shared or overwritten.

Confirm production still owns the live volume only:

```text
railway volume list -p 0ef0c480-c15e-41f3-8bc7-c9c0222070d8 -e 37ace515-d637-4b3c-aed6-640aac8a9529 --json
```

Production environment id (for contrast only): `37ace515-d637-4b3c-aed6-640aac8a9529`.

## Owner next steps (required before staging is usable)

### 1. Attach a **new empty** volume at `/data` (staging env only)

Deploy / ensure the `rustenburg-today` service exists in the **staging** environment **without** cloning production volume bindings. Then create a **new** volume mounted at `/data`:

```text
railway volume add ^
  -p 0ef0c480-c15e-41f3-8bc7-c9c0222070d8 ^
  -e b659510c-7cdd-4d72-8b9b-e140b06984c1 ^
  -s 6bcf2c6e-6bfa-43cc-b7fc-0f5b1e3d4029 ^
  -m /data ^
  --json
```

Bash / PowerShell one-liner equivalent:

```text
railway volume add -p 0ef0c480-c15e-41f3-8bc7-c9c0222070d8 -e b659510c-7cdd-4d72-8b9b-e140b06984c1 -s 6bcf2c6e-6bfa-43cc-b7fc-0f5b1e3d4029 -m /data --json
```

Verify staging volumes (must **not** list `rustenburg-today-volume`):

```text
railway volume list -p 0ef0c480-c15e-41f3-8bc7-c9c0222070d8 -e b659510c-7cdd-4d72-8b9b-e140b06984c1 --json
```

Optional rename after create (use the new volume id from `volume add` JSON — never the production volume id):

```text
railway volume update --volume <NEW_STAGING_VOLUME_ID> --name rustenburg-today-staging-volume --json
```

### 2. Set staging-only environment variables

Generate a **new** session secret (never reuse production). Example:

```text
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Then set vars on the staging environment / service (skip deploy while iterating with `--skip-deploys` if needed):

```text
railway variable set ^
  DATA_DIR=/data ^
  SEED_DEMO=false ^
  SESSION_SECRET=<paste-new-random-secret> ^
  PAYMENT_PROVIDER=none ^
  -p 0ef0c480-c15e-41f3-8bc7-c9c0222070d8 ^
  -e b659510c-7cdd-4d72-8b9b-e140b06984c1 ^
  -s 6bcf2c6e-6bfa-43cc-b7fc-0f5b1e3d4029 ^
  --json
```

Also set staging-only site URL when the hostname is known:

```text
railway variable set NEXT_PUBLIC_SITE_URL=https://<staging-hostname> -p 0ef0c480-c15e-41f3-8bc7-c9c0222070d8 -e b659510c-7cdd-4d72-8b9b-e140b06984c1 -s 6bcf2c6e-6bfa-43cc-b7fc-0f5b1e3d4029 --json
```

| Variable | Staging guidance |
| --- | --- |
| `DATA_DIR` | **`/data`** (matches the new empty volume mount) |
| `SEED_DEMO` | **`false`** on shared staging unless owner deliberately wants labelled demos |
| `SESSION_SECRET` | **New** random secret (never reuse production) |
| `NEXT_PUBLIC_SITE_URL` | Staging URL (Railway `*.up.railway.app` or staging subdomain) |
| `PAYMENT_PROVIDER` | `none` (or Paystack **sandbox** keys only) |
| `PAYSTACK_SECRET_KEY` / public key | Sandbox only — never live keys |
| `PAYMENT_MODE` / `payment_mode` | `sandbox` or disabled |
| SMTP / OAuth client secrets | Prefer staging apps or leave unset |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Staging-only bootstrap if needed |

### 3. Deploy and smoke

1. Deploy the same commit/branch to staging (no production deploy from this wave).
2. Hit `/api/v1/health` and public `/en` routes on the staging hostname.
3. Run mutation / admin E2E **only** against staging.

### 4. Relink CLI to production when done

```text
railway environment link production
railway link -p 0ef0c480-c15e-41f3-8bc7-c9c0222070d8 -e production -s rustenburg-today
```

## Status for Wave 1 register

| Item | Status |
| --- | --- |
| Empty staging **environment** exists | **PASS** |
| Staging service + empty volume + vars | **BLOCKED** — owner action above |
| Staging public URL ready for E2E | **BLOCKED** until steps 1–3 |
