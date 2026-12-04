# Wave 2 final review report (pre-deploy)

**Date:** 4 December 2026  
**Branch:** `main` (local; **not pushed / not deployed**)  
**Paystack / live payments:** Untouched  
**Production records:** Not mutated  

---

## Commits ready for your review

| Commit | Summary |
| --- | --- |
| `985c982` | Contact 404 fix + Wave 2 docs/evidence (earlier) |
| `6917794` | **About page** — The Elite Crew (Pty) Ltd attribution |
| *(pending)* | Local staging docs + admin workflow staging tests + this report |

---

## 1. Contact page

- Route: `src/app/[locale]/contact/page.tsx`
- Mailbox: **`privacy@rustenburg.today`** (documented; not invented phone/address)
- Locales: EN / AF / TN strings for contact copy; page works for all locales via `[locale]`
- Footer + sitemap linked
- Tests: `tests/contact-page.test.ts`
- **Production still 404 until you approve deploy** of commits that include the contact page

---

## 2. About page attribution

Exact visible statement:

> Rustenburg Today was created and founded by The Elite Crew (Pty) Ltd.

- Placed prominently under the About intro; existing about body and disclaimer preserved
- No Elite Go mention
- Commit: **`6917794`**
- Tests: `tests/about-attribution.test.ts`

---

## 3. Staging choice — local R0/month

Documented in `docs/LOCAL_STAGING_SETUP.md`.

- Isolated `DATA_DIR` / temp dirs only  
- `PAYMENT_PROVIDER=none`  
- No production DB / secrets  
- `data-staging/` gitignored  

---

## 4. Content activation

`docs/CONTENT_ACTIVATION_PLAN_RUSTENBURG.md` — genuine Rustenburg content only; no fake listings.

---

## 5. Admin workflow execution (local staging)

Harness: `tests/admin-workflow-staging.test.ts`  
Evidence: `evidence/wave2-staging/admin-workflow-results.json`

| Case | Result |
| --- | --- |
| A1–A4 Article create/edit/publish/unpublish + public visibility | **PASS** |
| B1–B3 Business create/verify + public list | **PASS** |
| C1–C2 Jobs create/publish | **PASS** |
| D1–D2 Events create/publish | **PASS** |
| E1–E4 Ads submit/approve/reject; unpaid not live | **PASS** |
| F2–F4 Desk assign / assign-all / revoke | **PASS** |
| G1–G4 Authz + isolation | **PASS** |

**Not claimed:** Full browser click-through of every admin tab UI on a running Next server (server-domain workflows above are verified in isolated staging DB).

---

## 6. Regression

Run `npm test` after final commit; expect all green including new about/contact/staging tests.

---

## 7. Restrictions held

- No Paystack  
- No live payments  
- No production test mutations  
- No content deletion on production  
- Working features preserved  

---

## 8. Blockers before “live complete”

1. **Your approval** to push + deploy (contact + about + docs).  
2. Owner-driven **content activation**.  
3. Browser UI admin pass optional on local `npm run dev` with `data-staging`.  
4. Wave 7 payments still separate.  

---

## Deployment request

**Do not deploy until you approve.**  
Requested next step after your review: `git push` then Railway deploy, then verify `/en/contact` and `/en/about` on production.
