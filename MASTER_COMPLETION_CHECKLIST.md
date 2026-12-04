# Rustenburg Today — Master completion checklist

**Baseline production:** Wave 1 @ `8e1b2df` / Railway `825fcfd4`  
**Rule:** Update status with evidence. Never mark VERIFIED without smoke proof.

Statuses: `TODO` · `IN_PROGRESS` · `DONE` · `TESTED` · `DEPLOYED` · `VERIFIED` · `BLOCKED`

## Wave 2 — Experience & auth

| Item | Status | Evidence |
| --- | --- | --- |
| Premium auth redesign (News24-inspired, RT brand) | IN_PROGRESS | `src/app/[locale]/auth/[action]/page.tsx` |
| Animated logo | IN_PROGRESS | `animated-brand-logo.tsx` + `auth-surface.css` |
| Password show/hide | IN_PROGRESS | `password-field.tsx` |
| Account menu outside-click | IN_PROGRESS | `account-menu.tsx` |
| Design system tokens | IN_PROGRESS | parallel agent |
| Homepage luxury transform | DONE | `src/app/[locale]/page.tsx`, `globals.css` hero/cluster rhythm |
| Mega-menu navigation | DONE | `src/components/primary-nav.tsx`, `src/lib/divisions.ts` `megaMenuGroups` |
| Public route shells / empty states | TODO | |
| Responsive matrix | TESTED | `tests/responsive-layout.test.ts` + `scripts/responsive-route-probe.mjs` (360/768/1280); Wave 3 CSS overflow/mega/table/form hardening in `globals.css` / `auth-surface.css` |

## Wave 3 — Platforms & ops

| Item | Status | Notes |
| --- | --- | --- |
| Admin dashboard polish | TODO | |
| Department provisioning UX | TODO | 29 desks need staff accounts (not broken auth) |
| Ticketing lifecycle | IN_PROGRESS | Organiser desk UX (ticket type select for complimentary, EmptyState/SectionHeading/StatusPill); live charge still BLOCKED on Paystack secrets |
| Property / business / marketplace / ads | IN_PROGRESS | Catalogue sections use EmptyState/SectionHeading/StatusPill; `CATALOGUE_SECTIONS` excludes wires from business/marketplace/property/ads; cart checkout empty/error polish; ad reporting = real viewable impressions/clicks only (`campaignStats`); campaign payment pills use verified/waived (not invented paid). Evidence: `tests/campaign-unpaid.test.ts`, `tests/property-viewing.test.ts`, `tests/subscriptions-cart-education.test.ts` |
| Analytics / email / SEO / security | DONE | Privacy collect `POST /api/v1/analytics/collect` + admin real aggregates; robots/sitemap/noindex for private shells; OAuth buttons hidden until configured; email brand templates (SMTP optional). Evidence: `tests/ops-seo-analytics.test.ts`, `tests/responsive-layout.test.ts` |
| E2E 28 journeys | TODO | |
| Production deploy + smoke | TODO | Use `railway up` (GitHub push alone does not ship image) |

## Owner blockers

1. `PAYSTACK_SECRET_KEY` + `PAYSTACK_WEBHOOK_SECRET`
2. OAuth app credentials (Google / Apple / Facebook)
3. Offsite backup `BACKUP_S3_*`
4. Editorial content fill
