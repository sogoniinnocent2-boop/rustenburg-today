# Wave 2 — Staging architecture proposal (not activated)

**Status:** Proposal only. No paid staging infrastructure was created.  
**Constraint:** Do not connect staging to production data or production payment credentials.

## Why staging is required

Production is the only Railway environment today. Authenticated admin, business, job, event and advertising create/publish flows must not be proven by writing throwaway public records into live `/data`.

## Options (cheapest first)

### Option A — Local staging (recommended cheapest) — **$0 / month**

| Item | Detail |
| --- | --- |
| App | Same repo; `npm run dev` or `npm run build && npm start` |
| Database | Separate folder e.g. `DATA_DIR=./data-staging` (gitignored) |
| Uploads | `$DATA_DIR/uploads` |
| Secrets | Local `.env.local` only — never copy production `SESSION_SECRET`, SMTP, payment keys |
| Seed | `SEED_DEMO=true` for labelled demos; optional local admin via `ADMIN_EMAIL` / `ADMIN_PASSWORD` |
| Backup | `npm run backup` with `BACKUP_OFFSITE_DIR` on another disk, or zip `data-staging` |
| Deploy | N/A — developers run locally |
| Rollback | Delete/recreate `data-staging` |

**Pros:** Zero extra cost; isolated; safe for Wave 3–6 mutation tests.  
**Cons:** Not a public URL; each machine has its own DB unless shared carefully.

### Option B — Railway second service (always-on staging)

| Item | Detail |
| --- | --- |
| Service | `rustenburg-today-staging` in same or separate Railway project |
| Volume | New volume e.g. `/data` **empty** (never clone production DB) |
| Env | Distinct `SESSION_SECRET`, `NEXT_PUBLIC_SITE_URL`, `PAYMENT_PROVIDER=none`, no Paystack/PayFast live keys, no production SMTP if avoidable |
| Domain | Railway `*.up.railway.app` or a staging subdomain later |
| Sleep | Prefer Railway **serverless/sleep** if available on the plan to cut idle cost |

**Estimated monthly cost (Railway public rates, USD):**

- Workspace already on **Hobby ($5/mo)** or **Pro ($20/mo)** — subscription usually already paid for production.
- Incremental staging usage (illustrative always-on small box): ~0.5–1 GB RAM + fractional CPU + **0.5–1 GB volume**.
  - RAM ~$5–10/mo · CPU ~$2–5/mo · Volume ~$0.08–0.15/mo · egress variable.
- **Rough total for always-on staging add-on: about $7–15/mo** on top of existing production usage (often partly absorbed if total usage stays within plan included credit).
- **With sleep/serverless when idle: often closer to $1–5/mo** usage, subject to Railway plan rules.

Sources: [Railway pricing](https://docs.railway.com/pricing), [plans](https://docs.railway.com/pricing/plans) (Hobby $5 incl. $5 usage; Pro $20 incl. $20 usage; RAM $10/GB/mo; CPU $20/vCPU/mo; volume $0.15/GB/mo).

**Do not activate Option B without owner approval** (this Wave did not create it).

### Option C — Railway PR / ephemeral environments

Use ephemeral deploys for PR verification if the project enables them. Cost is bursty; still needs an isolated volume or ephemeral disk policy. Good for UI checks; weaker for long-lived admin E2E data.

## Recommended path

1. **Now:** Use **Option A ($0)** for admin workflow scripts and mutation tests.  
2. **Later (approval):** Add Option B only if a shared HTTPS staging URL is required for non-dev reviewers.

## Safe test accounts (local/staging only)

Create labelled accounts such as:

- `admin.staging@example.invalid`
- `editor.staging@example.invalid`
- `business.staging@example.invalid`

Store passwords only in ignored local files (same pattern as `data/bootstrap-admin.txt`). Never reuse production passwords.

## Backup / restore (staging)

1. Stop writes.  
2. Copy `$DATA_DIR/rustenburg.db` → `backups/rustenburg-staging-<stamp>.db`.  
3. Restore by replacing DB file only on staging/local — never onto production `/data` without an explicit disaster procedure.

## Deployment / rollback (if Option B approved later)

1. Deploy from `main` or a release tag to staging first.  
2. Run admin E2E + `npm test`.  
3. Only then approve production deploy.  
4. Rollback: redeploy previous Railway deployment ID; volume data restored from staging backup if needed.

## Payment credentials

Staging/local: `PAYMENT_PROVIDER=none`. No Paystack. No production PayFast.
