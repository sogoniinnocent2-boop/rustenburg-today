# Wave 2 delivery — Critical repairs & safe testing foundation

**Baseline:** `main @ df302f2`  
**Completed:** 4 December 2026  
**Production deploy:** **Not performed** (awaiting your approval)  
**Paystack / live payments:** **Not touched**

---

## 1. Contact page repair (RT-F-001)

### Cause
There was **no** `src/app/[locale]/contact` route. Privacy copy referred to an operator address “published on this site”, but nothing published it. Footer had About/legal links only.

### Fix
- Added `/[locale]/contact` page.
- Uses only the documented mailbox `privacy@rustenburg.today` (from `.env.example` `VAPID_SUBJECT`).
- **No** phone number or street address invented.
- Contact action = `mailto:` (no fake form backend).
- Footer + sitemap updated; EN/AF/TN strings added.
- Health API now also returns `usersActive` (clarifies RT-F-003 without removing `users` total).

### Evidence
- Unit tests: `tests/contact-page.test.ts`
- Regression: `npm test` (see §5)
- Local route verification after your production deploy approval: expect `200` on `/en/contact`, `/af/contact`, `/tn/contact`

### Files
- `src/app/[locale]/contact/page.tsx` **(new)**
- `src/lib/i18n.ts`
- `src/components/chrome.tsx`
- `src/app/sitemap.ts`
- `src/app/api/v1/[...path]/route.ts`
- `tests/contact-page.test.ts` **(new)**

---

## 2. Staging cost & architecture proposal (RT-F-002)

See **`docs/WAVE_2_STAGING_PROPOSAL.md`**.

| Option | Monthly cost (est.) | Activated? |
| --- | --- | --- |
| **A. Local `DATA_DIR=./data-staging`** | **$0** | Recommended now; not a Railway resource |
| B. Always-on Railway staging service | ~**$7–15** usage add-on (often partly inside Hobby/Pro included credit) | **No — needs your approval** |
| B with sleep/serverless | Often ~**$1–5** | **No** |

Cheapest safe option: **Option A ($0)**.

---

## 3. Admin workflow test plan

See **`docs/WAVE_2_ADMIN_WORKFLOW_TEST_PLAN.md`**.

Covers article CRUD/publish, business/job/event, advertising submit/approve/reject, users/departments, authz, audit, regression.

**None of these workflows are claimed verified yet** — they require staging execution.

---

## 4. Empty-section root-cause (RT-F-004 / RT-F-011)

See **`docs/WAVE_2_EMPTY_SECTIONS_ROOT_CAUSE.md`**.

**Verdict:** Public list queries filter published records correctly. Production tables for businesses, products, jobs, events, campaigns, community, podcasts, videos, properties are **empty (0)**. This is a **content shortage**, not a broken catalogue query. News has **8** published non-demo articles (thin but not zero).

Content activation plan is in that doc — **owner approval required** before inventing or seeding fake public listings.

---

## 5. Security & regression

| Check | Result |
| --- | --- |
| `npm test` | **65/65 PASS** (was 63; +2 contact tests) |
| Payment protections | Unchanged (`PAYMENT_PROVIDER` / webhook / browser pay refuse) |
| Auth/permissions | Unchanged |
| Production DB writes | **None** |
| Production deploy | **None** |

---

## 6. Exact files changed

| Path | Change |
| --- | --- |
| `src/app/[locale]/contact/page.tsx` | New contact page |
| `src/lib/i18n.ts` | Contact copy EN/AF/TN |
| `src/components/chrome.tsx` | Footer contact links |
| `src/app/sitemap.ts` | `/contact`, `/about`, guidelines |
| `src/app/api/v1/[...path]/route.ts` | `usersActive` on health |
| `tests/contact-page.test.ts` | New tests |
| `docs/WAVE_2_STAGING_PROPOSAL.md` | New |
| `docs/WAVE_2_ADMIN_WORKFLOW_TEST_PLAN.md` | New |
| `docs/WAVE_2_EMPTY_SECTIONS_ROOT_CAUSE.md` | New |
| `WAVE_2_DELIVERY.md` | This file |

---

## 7. Remaining blockers

1. **Your approval** to deploy Wave 2 to production (contact page not live until then).  
2. **Staging choice:** approve local-only vs paid Railway staging.  
3. **Content activation** for empty verticals (editorial/business owners).  
4. **Admin E2E** still unrun until staging.  
5. **Paystack** still Wave 7.  
6. OAuth / VAPID still owner credentials.

---

## Stop

Wave 2 investigation and implementation for the approved scope is complete. Awaiting review before Wave 3 and before any production deploy.
