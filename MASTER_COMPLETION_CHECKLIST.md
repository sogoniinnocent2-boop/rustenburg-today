# Rustenburg Today — Master completion checklist

**Baseline production:** Wave 1 @ `8e1b2df` / Railway `825fcfd4`  
**Current GitHub main:** advancing on `main` (see `git log`)  
**Latest verified Railway deploy:** `b46985a0` (SUCCESS) @ commit `97e931e`  
**Rule:** Update status with evidence. Never mark VERIFIED without smoke proof.

Statuses: `TODO` · `IN_PROGRESS` · `DONE` · `TESTED` · `DEPLOYED` · `VERIFIED` · `BLOCKED`

## Wave 2 — Experience & auth

| Item | Status | Evidence |
| --- | --- | --- |
| Premium auth redesign (News24-inspired, RT brand) | VERIFIED | Prod `/en/auth/sign-in` shows Welcome Back; no OAuth secret leak |
| Animated logo | VERIFIED | Prod HTML includes `rt-logo-stage` / `rt-logo-mark` |
| Password show/hide | VERIFIED | Prod sign-in includes password toggle |
| Account menu outside-click | DONE | `account-menu.tsx` |
| Design system tokens | DONE | `globals.css` + `surface-*` |
| Homepage luxury transform | DONE | Commerce band + editorial hero |
| Mega-menu navigation | DONE | `megaMenuGroups` + `primary-nav.tsx` |
| Public route shells / empty states | DONE | Section surfaces + EmptyState catalogue isolation |
| Responsive matrix | TESTED | `tests/responsive-layout.test.ts` + probe script |
| Locale loading skeletons | DONE | `[locale]/loading.tsx` |

## Wave 3 — Platforms & ops

| Item | Status | Notes |
| --- | --- | --- |
| My Rustenburg dashboard | DONE | Real SQLite aggregates |
| Admin dashboard polish | DONE | Real counts + Paystack readiness pills |
| Department / desk authenticated UI | DONE | `/department` surface-dashboard; real coverage/drafts/published from `coverageBySection` + `deskItems`/`deskStoryReport`; `/desk` redirects; admin assign-all unchanged |
| Private-route HTTP redirect | VERIFIED | Prod `307` → `/en/auth/sign-in?next=/my|/cart|/admin` |
| Ticketing lifecycle | IN_PROGRESS | QR/check-in/commission present; live charge BLOCKED |
| Property / business / marketplace / ads | DONE | Empty states + honest campaign stats; unpaid until verified |
| Search filters + empty states | DONE | `search/page.tsx` |
| Analytics / email / SEO / security | DONE | Collect endpoint, robots/sitemap noindex, OAuth gated |
| E2E 28 journeys | TESTED | Service-level SQLite suite `tests/wave3-journeys.test.ts` covers all 28 master journeys (register→analytics) via real server modules; unpaid/complimentary only — never invents paid. Evidence: `npx tsx --test tests/wave3-journeys.test.ts` 10/10 + `npm test` 174/174 (~57s). Gaps: headed browser matrix; live Paystack sandbox charge for journeys 8 & 23 (BLOCKED on secrets); orphan business “claim” API absent (owner register + admin verify covered instead) |
| Production deploy + smoke | VERIFIED | Deploy `b372db6a` / follow-up; health users=19; auth logo/Welcome Back; payments disabled honestly |

## Owner blockers

1. `PAYMENT_PROVIDER=paystack` + `PAYSTACK_SECRET_KEY` + `PAYSTACK_WEBHOOK_SECRET` (+ public key / `PAYMENT_MODE`)
2. OAuth: `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, Apple set, `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET`
3. Offsite backup `BACKUP_S3_*`
4. Editorial content fill + remaining department staff accounts (provisioning UI ready)
