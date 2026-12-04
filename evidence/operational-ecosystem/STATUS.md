# Operational ecosystem — evidence (submission centre + business claims)

Generated: 2026-12-04T18:15:00+02:00

## A. Deployment

| Item | Value |
| --- | --- |
| Starting production commit | `aae8d35` / Railway `62ded459` (prior baseline) |
| Working baseline before this phase | `7113f9b` |
| Final commit | `4fedd5a` (+ follow-up if badge UX patch lands) |
| Railway deployment ID | `5e3fd32a-61f0-4ec2-a82e-980baf2d1df4` |
| Deployment status | SUCCESS |
| Production URL | https://www.rustenburgtoday.co.za |
| Database preservation | Health `users: 19`, `usersActive: 4`, `database: ok` — no reset |

## B. Feature matrix (this slice)

| Module | Implemented | Tested | Production verified | Blocked / owner |
| --- | --- | --- | --- | --- |
| Public submission centre `/submit` | Yes | Yes | Yes (200 + screenshot) | Role approvals for privileged types |
| My submissions tracker | Yes | Yes | Route redirects unauthenticated to sign-in | — |
| Content-type forms (`/[section]/new`) | Existing + enhanced | Regression | Existing | Privileged roles |
| Business claim + admin review | Yes | Yes (claims test) | Form on business pages; admin queue | Real claim evidence |
| Admin readiness pending counts | Yes | Yes | Deployed | — |
| Payments | Gated | Yes | `provider: none`, `enabled: false` | Paystack secrets |
| OAuth | Gated | Yes | Buttons hidden when unset | Provider credentials |
| Fake content / invented stats | Not used | — | Honest empty states | Real editorial fill |

## C. Testing

- Total tests: **189**
- Passed: **189**
- Failed: **0**
- New tests: **5** (`tests/submissions-claims.test.ts`) + readiness assertions
- Typecheck: **pass**
- Browser: production Chrome screenshots under this directory

## D. Screenshots

- `home.png`, `mobile-home.png`
- `submit.png`, `mobile-submit.png`
- `business.png`, `opportunities.png`, `calendar.png`, `weekend.png`

## E. Owner actions

See `OWNER_LAUNCH_HANDOVER.md` — Paystack, OAuth, backups, real staff, real content, commercial prices.
