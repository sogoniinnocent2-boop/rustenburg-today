# Wave 1 — Railway staging environment

**Created:** 2026-12-04  
**Updated:** 2026-12-04 (service + volume + deploy SUCCESS)

| Field | Value |
| --- | --- |
| Environment name | `staging` |
| Environment ID | `b659510c-7cdd-4d72-8b9b-e140b06984c1` |
| Project | `rustenburg-today` (`0ef0c480-c15e-41f3-8bc7-c9c0222070d8`) |
| Staging service | `rustenburg-today-staging` (`44a9449c-d920-46a7-bb34-ee7e09344b0a`) |
| Staging volume | `rustenburg-today-staging-volume` (`160b4794-…`) mounted at `/data` |
| Public URL | https://rustenburg-today-staging-staging.up.railway.app |
| Deploy | `e8249196-9e14-4d85-a308-7e33b6d8022e` **SUCCESS** |
| Production service (do not confuse) | `rustenburg-today` (`6bcf2c6e-…`) |

## Critical constraint

**Do NOT attach the production volume (`rustenburg-today-volume`) to staging.**  
Staging uses a **new empty volume** so production SQLite / uploads are never shared or overwritten.

## Staging variables (current)

| Variable | Staging value |
| --- | --- |
| `DATA_DIR` | `/data` |
| `SEED_DEMO` | `false` |
| `SESSION_SECRET` | New random (not production) |
| `NEXT_PUBLIC_SITE_URL` | Staging hostname |
| `PAYMENT_PROVIDER` | `paystack` |
| `PAYSTACK_PUBLIC_KEY` | Test public key |
| `PAYMENT_MODE` | `sandbox` |
| `PAYSTACK_SECRET_KEY` / `PAYSTACK_WEBHOOK_SECRET` | **Owner must set** |
| `BACKUP_OFFSITE_DIR` | Outside `/data` tree with `BACKUP_ALLOW_SAME_VOLUME=true` (Railway single-disk honesty) |
| `PAYSTACK_TRANSFERS_ENABLED` | `false` |

## Paystack URLs (register in Dashboard Test Mode)

- Callback: `https://rustenburg-today-staging-staging.up.railway.app/api/v1/payments/callback`
- Webhook: `https://rustenburg-today-staging-staging.up.railway.app/api/v1/payments/webhook`

## Relink CLI to production when done

```text
railway environment link production
railway link -p 0ef0c480-c15e-41f3-8bc7-c9c0222070d8 -e production -s rustenburg-today
```

## Status

| Item | Status |
| --- | --- |
| Empty staging environment | **PASS** |
| Staging service + empty volume + vars | **PASS** |
| Staging public URL + health | **PASS** |
| Paystack sandbox charge | **BLOCKED** on secrets |
| Durable different-disk offsite | **PARTIAL** (restore drill PASS; other disk unavailable) |
