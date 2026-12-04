# Local staging setup (R0 / $0 per month)

**Decision:** Use isolated local staging only. No Railway staging service activated.

## Setup

```powershell
# From the repo root — never point this at production /data
$env:DATA_DIR = "$PWD\data-staging"
$env:SEED_DEMO = "true"
$env:PAYMENT_PROVIDER = "none"
$env:NEXT_PUBLIC_SITE_URL = "http://localhost:3000"
# Leave PAYFAST_*, Paystack, production SMTP, and production SESSION_SECRET unset
npm run dev
```

Add `data-staging/` to local ignores if not already covered (parent `data` is gitignored; keep `data-staging` out of git as well).

## Rules

| Rule | Detail |
| --- | --- |
| Database | Only `DATA_DIR=./data-staging` (or a temp dir created by tests) |
| Production | Never copy `/data/rustenburg.db` from Railway into staging for mutation tests |
| Secrets | Separate local `.env.local`; never paste production payment/session secrets |
| Payments | Always `PAYMENT_PROVIDER=none` |
| Accounts | Use `@example.invalid` emails for automated tests |

## Automated admin workflow evidence

```powershell
npx tsx --test tests/admin-workflow-staging.test.ts
```

Writes `evidence/wave2-staging/admin-workflow-results.json`.

## Limitations

- No shared HTTPS URL for non-developer reviewers.
- Each machine has its own staging DB unless you deliberately share a zip of `data-staging` (still not production).
- Browser UI click-through of admin tabs is optional extra; server-side workflow cases A–G are covered by the staging test above.

## When to revisit paid Railway staging

Only if you need a persistent public staging URL for stakeholders. See `docs/WAVE_2_STAGING_PROPOSAL.md` (Option B ~$7–15/mo). Requires explicit approval.
