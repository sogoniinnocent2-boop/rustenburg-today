# Final launch blockers — completion matrix

**Checked:** 2026-12-04  
**Production tip (git `main`):** `9efc785` (post-`d9950ab` visual evidence commits)  
**Railway production deploy:** `048a4a56` SUCCESS (supersedes `e33ae4ee`)  
**Health:** 19 users · database ok  
**Tests:** `npm test` → **192/192 pass**  
**Guide:** `FINAL_OWNER_CONFIGURATION_GUIDE.md`

| Blocker | Code complete | Owner configuration | Tests | Production verification |
| --- | --- | --- | --- | --- |
| Paystack | **Yes** — init, verify, dual webhook signatures, idempotency, refunds offline, provider-status, admin finance | **Blocked on you** — set `PAYMENT_PROVIDER=paystack`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `PAYMENT_MODE=sandbox` on Railway production | **Yes** — webhook/init/e2e unit suite green | **Not yet** — live `provider=none`, `enabled=false` (`paystack-provider-status-production.json`). No sandbox charge possible until secrets land |
| Google OAuth | **Yes** — start/callback, state CSRF, merge-safe linking, gated buttons | **Blocked on you** — Google Cloud client + `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | **Yes** — unconfigured + state + link tests | **Gated correctly** — no `/api/auth/google` button on production sign-in (`oauth-disabled-production.json`). Live Google login **not** completed (no credentials) |
| Apple OAuth | **Yes** — form_post `SameSite=None` state cookie, email-optional return, Account → Link Apple | **Blocked on you** — Services ID + Team/Key/Private key (all four vars) | **Yes** — JWT, returning-without-email, link Apple | **Gated correctly** — no Apple start link on production sign-in. Live Apple login **not** completed |
| Facebook OAuth | **Yes** — callback, no-email placeholder path, link UI | **Blocked on you** — Meta App ID/Secret | **Yes** — no-email + link tests | **Gated correctly** — no Facebook start link on production sign-in. Live Facebook login **not** completed |
| Offsite backups | **Yes** — directory offsite + optional S3/R2, admin pills, `backup:restore-test` | **Blocked on you** — set `BACKUP_OFFSITE_DIR` (+ `BACKUP_S3_*` for object store) on ops/backup runner | **Yes** — operations backup/restore isolation tests + live `npm run backup:restore-test` | **Partial** — isolated restore **PASS** (`backup-restore-test.json`, `touchedLiveDataDir:false`). Production Railway has **no** `BACKUP_S3_*` / offsite vars yet → durable DR upload not demonstrated |
| Editorial publishing | **Yes** — CMS draft→review→publish, Main story, City Pulse from published rows only, **Editorial planner** admin tab, submission centre | **Needs real staff + reporting** — proposals in `docs/EDITORIAL_LAUNCH_PROPOSALS.md`; do not invent news | **Yes** — CMS journey + planner snapshot + department matrix | **Partial** — `/en/submit` **200**; `/en/admin/cms` **307** without session (auth gate). End-to-end publish of a **new** genuine article on production still requires your editor account + real copy |

## Exact owner actions remaining

1. **Paystack (Railway production):** set the five vars in Section A of `FINAL_OWNER_CONFIGURATION_GUIDE.md`, register webhook/callback URLs, redeploy, then run one Test Mode charge and confirm `provider-status` shows both secret flags true.
2. **OAuth:** configure Google and/or Apple and/or Facebook consoles with production callbacks; set Railway vars; redeploy; complete one real sign-in per provider.
3. **Backups:** provision private R2/S3 bucket + `BACKUP_OFFSITE_DIR` on an ops runner; `npm run backup` then `npm run backup:restore-test -- <offsite.db>`; confirm Admin → Readiness pills.
4. **Editorial:** assign real desk staff; publish genuine articles via CMS; set Main story; fill City Pulse sources only with approved records.

## Engineering shipped this pass (pending your deploy authorisation)

- Apple CSRF cookie fix (`SameSite=None; Secure`)
- Apple returning users without email
- Apple account linking
- Optional `GOOGLE_CALLBACK_URL` / `APPLE_CALLBACK_URL` / `FACEBOOK_CALLBACK_URL`
- Admin **Editorial planner** (`/en/admin/planner`)
- `FINAL_OWNER_CONFIGURATION_GUIDE.md` + launch proposals
- Evidence under `evidence/final-launch-blockers/`

**Not done (by design):** live payments, Transfer, inventing news, resetting production data, claiming OAuth/Paystack “works” without your credentials.
