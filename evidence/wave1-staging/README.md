# Wave 1 — Railway staging environment

**Created:** 2026-12-04  
**Command:** `railway environment new staging --json` (no `--duplicate production`)  
**Result:** Environment created successfully.

| Field | Value |
| --- | --- |
| Environment name | `staging` |
| Environment ID | `b659510c-7cdd-4d72-8b9b-e140b06984c1` |
| Project | `rustenburg-today` (`0ef0c480-c15e-41f3-8bc7-c9c0222070d8`) |
| CLI after create | Relinked to **production** (`railway environment link production` + service link) |

## Critical constraint

**Do NOT attach the production volume (`rustenburg-today-volume`) to staging.**  
Staging must use a **new empty volume** so production SQLite / uploads are never shared or overwritten.

## Owner next steps (required before staging is usable)

### 1. Attach a new empty volume (not production)

In Railway dashboard → project `rustenburg-today` → environment **staging**:

1. Add / deploy the `rustenburg-today` service into staging **without** cloning production volume bindings.
2. Create a **new** volume (e.g. `rustenburg-today-staging-volume`) mounted at `/data`.
3. Confirm production still owns `rustenburg-today-volume` only.

CLI sketch (owner-operated; verify current Railway volume CLI before running):

```text
railway environment link staging
# create NEW volume for staging — never bind rustenburg-today-volume
# then: railway environment link production
```

### 2. Set staging-only environment variables

Copy structure from production, but use **distinct** secrets and disable live money:

| Variable | Staging guidance |
| --- | --- |
| `SESSION_SECRET` | New random secret (never reuse production) |
| `NEXT_PUBLIC_SITE_URL` | Staging URL (Railway `*.up.railway.app` or staging subdomain) |
| `PAYMENT_PROVIDER` | `none` (or Paystack **sandbox** keys only) |
| `PAYSTACK_SECRET_KEY` / public key | Sandbox only — never live keys |
| `PAYMENT_MODE` / `payment_mode` | `sandbox` or disabled |
| SMTP / OAuth client secrets | Prefer staging apps or leave unset |
| `SEED_DEMO` | Optional `true` for labelled demo content |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Staging-only bootstrap if needed |
| `DATA_DIR` | Leave default so `/data` volume is used |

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
