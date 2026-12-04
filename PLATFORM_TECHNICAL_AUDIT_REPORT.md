# Rustenburg Today — Complete Platform Discovery & Technical Audit

**Audit date:** 3 December 2026 (SAST)  
**Auditor mode:** Read-only (no code changes, no deploy, no Paystack connection, no secret exposure)  
**Public URL:** https://www.rustenburgtoday.co.za  
**Repo:** https://github.com/sogoniinnocent2-boop/rustenburg-today (`main` @ `df302f2`)  
**Local path:** `C:/Users/cash/OneDrive/Music/Rustenburg Today`  
**Production:** Railway project `rustenburg-today`, service Online, deployment `6888e7cf`, volume `/data`

Status vocabulary used below:

| Status | Meaning |
| --- | --- |
| **FULLY VERIFIED** | Exercised successfully in this audit or with recorded evidence |
| **IMPLEMENTED** | Working code exists; not fully re-exercised end-to-end here |
| **PARTIALLY IMPLEMENTED** | Important pieces exist; gaps remain |
| **NOT IMPLEMENTED** | No working implementation found |
| **BLOCKED** | Depends on missing credentials / owner content / external approval |

---

## 1. Executive summary — what Rustenburg Today actually is

Rustenburg Today is a **Next.js 15 App Router monolith** for Rustenburg (North West, South Africa). It is a **digital city platform**: local news/wire ingestion, department content desks, community, marketplace, jobs, events, business directory, advertising campaigns, learning tools, SafeTrack safety flows, and many city verticals — served as one Node process with **SQLite + uploads on a Railway volume**.

It is **live in production** (health OK, HTTPS, 19 users at audit time). Core browsing, auth (email/password), department desks, admin CMS surfaces, free official-news alerts, and honesty notices around payments are real.

It is **not** a finished paid commerce platform yet: **card checkout is deliberately disabled**, the prepared provider in code/env is **PayFast (not Paystack)**, OAuth social login and web push remain **BLOCKED** without credentials, and original published journalism on production has historically been thin/empty (editors must supply content).

**Bottom line:** A broad, honestly gated city platform is already built and hosted. Paid advertising, sponsored placements, and memberships have **data models + approval/webhook plumbing**, but **no live payment provider**. Paystack is a **new integration**, not a rename of existing PayFast stubs.

---

## 2. Business model — how it works and makes money

### Intended value

- **Audience:** Rustenburg residents, readers, job seekers, local businesses, organisers, learners.
- **Value proposition:** One local site for news, city departments, classifieds, directory, events, and civic tools — with multilingual UI keys (EN / AF / TN).
- **Content model:** Department editors publish section pages; wire ingestion (e.g. multi-source / SAnews-style) feeds news; Official Stories / Main Editorial are first-party journalism slots.

### Revenue streams in code (verified)

| Stream | Status | Notes |
| --- | --- | --- |
| Business advertising campaigns | **PARTIALLY IMPLEMENTED** | Submit → admin approve → payment verified/waived → live. Live money path **BLOCKED** |
| Business subscription plans (Free→Enterprise) | **PARTIALLY IMPLEMENTED** | Plans + preview when payments off; paid activation via webhook |
| Marketplace orders | **PARTIALLY IMPLEMENTED** | Orders create as unpaid; browser cannot mark paid |
| Event tickets | **PARTIALLY IMPLEMENTED** | Ticket orders + webhook branch; live checkout off |
| Course enrolments (paid) | **PARTIALLY IMPLEMENTED** | Webhook can activate enrolment |
| Sponsorships table | **IMPLEMENTED** (schema) | Limited product surface; not a full self-serve sponsor product |
| Tips / subscriber-only posts | **NOT IMPLEMENTED** | Plans page explicitly says closed until provider connected |

### Free (by design)

News reading, jobs browsing, notices, core lessons, K53 practice, games, competition entry, public posts/follows, free official news subscription (alert prefs), quote requests for customers.

---

## 3. Complete feature inventory

### Platform / ops

| Feature | Status | Evidence |
| --- | --- | --- |
| Next.js site + Tailwind UI | **FULLY VERIFIED** | Live 200s; `package.json` |
| SQLite on `/data` | **FULLY VERIFIED** | `railway.toml`, health `database:ok` |
| Health API | **FULLY VERIFIED** | `GET /api/v1/health` → `{ok:true, users:19}` |
| robots.txt / sitemap | **FULLY VERIFIED** | Live 200 |
| Unit tests | **FULLY VERIFIED** | `npm test` → **63/63 pass** (3 Dec 2026) |
| Backups on volume | **IMPLEMENTED** | `/data/backups/*`; prior restore drill evidence |
| Off-site backup script | **IMPLEMENTED** | `npm run backup` requires `BACKUP_OFFSITE_DIR` |

### Content & news

| Feature | Status | Evidence |
| --- | --- | --- |
| Section pages (36 slugs in `sections.ts`) | **FULLY VERIFIED** | Routes 200; empty states OK |
| Department desk hub + switcher | **FULLY VERIFIED** | Prior 96/96 + login parties evidence |
| CMS / desk publish | **IMPLEMENTED** | `content-cms.tsx`, desk forms, tests |
| Official Stories + subscribe | **IMPLEMENTED** | Components + alert_subscriptions; content volume owner-dependent |
| Main Editorial hero | **PARTIALLY IMPLEMENTED** | Slot system + tests; may be empty live |
| Wire ingest / multi-source | **IMPLEMENTED** | Admin ingest/coverage tabs |
| Search | **FULLY VERIFIED** | `/en/search` 200; prior smoke |

### Commerce & city

| Feature | Status | Evidence |
| --- | --- | --- |
| Business directory | **IMPLEMENTED** | `commerce.ts` register/list; `/en/business` 200 |
| Advertising products & campaigns | **PARTIALLY IMPLEMENTED** | Full workflow minus provider checkout |
| Marketplace listings/orders | **PARTIALLY IMPLEMENTED** | Checkout disabled notice live |
| Jobs / events / property / food / … verticals | **IMPLEMENTED** | Schema + section pages; depth varies |
| Business plans `/en/plans` | **FULLY VERIFIED** | Live honesty text; seeded prices |
| Tickets / loyalty / books / practice | **IMPLEMENTED** | Dedicated pages; money paths gated |

### Auth & account

| Feature | Status | Evidence |
| --- | --- | --- |
| Email/password register/login | **FULLY VERIFIED** | Tests + prior prod login parties PASS |
| Account privacy/export/delete | **IMPLEMENTED** | Account tabs |
| Google / Apple / Facebook OAuth | **BLOCKED** | Credentials missing; UI honesty; tests assert closed |
| Web Push | **BLOCKED** | VAPID env empty |
| SMTP mail | **IMPLEMENTED** | Env present in prior launch report; outbox if unset |

---

## 4. Website and user experience audit

Live HTTP smoke (3 Dec 2026):

| Path | Result |
| --- | --- |
| `/en` homepage | **200** |
| `/en/news`, `/en/jobs`, `/en/events`, `/en/business`, `/en/marketplace`, `/en/advertising`, `/en/plans`, `/en/search` | **200** |
| `/en/auth/sign-in`, `/en/about`, `/en/legal/privacy`, `/en/department` | **200** |
| `/en/account`, `/en/admin` (anonymous) | **307** redirect (auth gate) |
| `/robots.txt`, `/sitemap.xml`, `/api/v1/health` | **200** |

### Notable UX facts

- **Homepage:** Brand + city navigation + Official Stories / subscribe surfaces + advertise CTA (`src/app/[locale]/page.tsx`).
- **Marketplace:** Explicit “Card and wallet checkout is not active yet” when `paymentProviderStatus().enabled` is false (**FULLY VERIFIED** live).
- **Plans:** States payment mode disabled → priced plans become **preview**, not revenue (**FULLY VERIFIED** live).
- **Mobile:** CSS overflow safeguards present; full device matrix not re-screenshot in this audit → **PARTIALLY** for responsive claim.
- **Error/empty:** Section grids use empty states; not every vertical has rich seed content in production.

Assumption (not verified pixel-by-pixel): every deep `[section]/[slug]` detail page works for seeded IDs; browsing empty lists works.

---

## 5. Admin dashboard audit

**Route:** `/[locale]/admin/[[...tab]]`  
**Gate:** roles `administrator` | `editor` | `moderator` | `journalist` (CMS further restricted).

**Tabs** (`city-admin.tsx` `adminTabs`): dashboard, cms, news, ingest, coverage, editorial, hero, topfive, media, reports, complaints, jobs, ads, radio, homepage, weather, departments.

| Capability | Status |
| --- | --- |
| Content CMS | **IMPLEMENTED** |
| Wire / source / coverage | **IMPLEMENTED** |
| Main story / top five | **IMPLEMENTED** |
| Campaign moderation queue | **IMPLEMENTED** (pending campaigns listed) |
| Advertising rules desk | **IMPLEMENTED** |
| Department assign-all / coverage | **FULLY VERIFIED** (prior login parties + admin controls) |
| Mark marketplace order paid from UI | **NOT IMPLEMENTED** (explicit denial) |
| Manual campaign payment verify | **IMPLEMENTED** (`verifyCampaignPayment`, permission `payments.reconcile`) |

**Department desk:** `/[locale]/department` — hub of assigned desks + DeskSwitcher; three production editors each with 32 desks (prior evidence).

---

## 6. Backend and database architecture

### Stack

| Layer | Choice |
| --- | --- |
| Frontend/Backend | Next.js 15 + React 19 (Server Actions + App Router) |
| Validation | Zod |
| DB | SQLite via `node:sqlite` `DatabaseSync` (`src/server/db.ts`) |
| Session | Signed cookie `rt_session` (`src/server/session.ts`, `crypto.ts` scrypt passwords) |
| Hosting | Railway Nixpacks → `next start`, healthcheck `/api/v1/health` |
| Persist | Volume `/data` → `rustenburg.db`, `uploads/`, `backups/` |

### API

- Catch-all: `src/app/api/v1/[...path]/route.ts` (health, search-ish routes, **payments webhook**, rejects browser `/pay`).
- OAuth: `/api/auth/google|apple|facebook` (+ callbacks).
- AI: `/api/v1/ai` stays off until configured (tests assert unavailable).
- Primary mutations: **Server Actions** in `src/server/actions.ts` (large surface).

### Major schema domains (`schema.sql` + migrations in `db.ts`)

Users/sessions/roles · articles/translations/tags · community · media (podcast/tv/radio) · businesses · **advertising_*** · marketplace/orders · **payments / payment_webhook_events / refunds / disputes** · jobs · courses · events/tickets · city vertical tables · SafeTrack · alerts/push · **commercial_plans / business_subscriptions** · department_assignments · audit/rate_limits.

---

## 7. User roles and permissions

Defined in `src/server/access.ts`:

- **Privileged staff:** `administrator`, `editor`, `journalist`, `moderator`, SafeTrack officer roles, `department_editor`.
- **Default on register:** `resident`, `reader`, `contributor`, `buyer`, `job_seeker`, `student`, `ticket_buyer`.
- **Requestable (not self-serve grant in ROLES.selfServe):** seller, employer, business_owner, advertiser, creator, organiser, etc. via role request flows.

**Fact:** Almost all `selfServe: false` in `ROLES`; elevated access is admin/assignment driven.  
**Production operators (prior verify):** 1 administrator + 3 department editors covering all manageable desks.

---

## 8. Advertising system assessment

### What exists

1. **Products** — `advertising_products` (placements; seeded names include video/job/event advertising; popup product in migrations).
2. **Campaign create** — `createCampaign` requires `advertising.create`; status `submitted`, approval `pending`, payment `unpaid`; creative stored pending.
3. **Restrictions** — tobacco/weapons prohibited; political/health restricted (`db.ts` seeds).
4. **Admin review** — `reviewCampaign` → approved/rejected.
5. **Go live rule** — `liveCampaigns`: approved + payment `verified|waived` + date window + creative approved.
6. **Events** — impressions/clicks with dedupe (`advertising_events`).
7. **Advertiser UI** — Account → Advertisements lists campaigns; `/advertising` + `/advertising/new`.
8. **Homepage** — Sponsored slot empty-state copy when none live.

### What does not work yet for revenue

- No Paystack (or PayFast) checkout redirect / hosted payment page wired to create a provider session.
- `paymentProviderStatus()` **always returns `enabled: false`** until a sandbox success policy is met (currently never enables).
- Manual verify path exists for staff with `payments.reconcile` (offline reference) — operational workaround, not self-serve card pay.

**Honest status:** Advertising **workflow IMPLEMENTED**; **paid self-serve checkout NOT IMPLEMENTED / BLOCKED**.

---

## 9. Subscription system assessment

### Business plans (`commercial_plans` seeded)

| Code | Name | Rank | Price (cents) | Notes |
| --- | --- | --- | --- | --- |
| free | Free | 0 | 0 | Profile + free tools |
| starter | Starter | 1 | 4900 (R49) | Open quotes |
| growth | Growth | 2 | 9900 (R99) | Feature own deal |
| professional | Professional | 3 | 19900 (R199) | Same tools as Growth (test price honesty) |
| business_plus | Business Plus | 4 | 39900 (R399) | Same tools as Growth |
| enterprise | Enterprise | 5 | 0 until admin sets | Checkout closed until priced |

### Behaviour (`commercial.ts` / `/plans`)

- `payment_mode` setting default **disabled** → paid plans become **preview** (not revenue).
- If payments open: status `unpaid` until webhook activates.
- Cancel supported; admin can update listed prices.
- **No recurring billing engine** (no cron renewals, no provider subscription IDs) — **PARTIALLY IMPLEMENTED**.
- Free **news** subscription = alert preference (`subscribeOfficial`), not a paid membership.

---

## 10. Security assessment

### Strengths (verified in code / prior launch)

- Scrypt password hashing; timing-safe compare.
- Signed httpOnly session cookie; secure flag in production.
- Rate limits on login and many write paths.
- Browser cannot mark orders/campaigns paid (`refuseBrowserPayment`, API rejects `/pay`).
- Webhook requires HMAC `x-payment-signature` + `PAYMENT_WEBHOOK_SECRET`.
- CSP / security headers (prior launch report); robots disallow sensitive desks.
- Account export/deletion paths; demo content filters for public lists.
- Secrets expected via env; `data/` gitignored; bootstrap passwords local/volume only.

### Gaps / risks

- SQLite single-writer → must stay **one replica** (documented in `railway.toml`).
- Payment webhook provider field hardcodes `'sandbox'` in inserts — fine for stub; needs provider-aware design for Paystack.
- OAuth/VAPID/payment secrets absent → features closed (good), but SMTP/session must remain strong in prod.
- Broad role/permission matrix increases misconfiguration risk if roles granted liberally.
- This audit did **not** perform penetration testing.

**Sensitive data:** No passwords/keys included in this report.

---

## 11. Hosting and deployment assessment

| Item | Status |
| --- | --- |
| Domain HTTPS www | **FULLY VERIFIED** |
| Railway Online + volume | **FULLY VERIFIED** |
| GitHub remote synced | **FULLY VERIFIED** (`main` includes launch + evidence commits) |
| Health users count | **19** (3 Dec 2026) |
| Auto-scale multi-node | **Unsuitable** with current SQLite design |
| Config-as-code warning | Railway deprecating `railway.toml` format by 2026-12-01 — migrate to IaC when convenient |

---

## 12. Payment readiness assessment (Paystack — do not integrate yet)

### What the platform already has

- Tables: `payments`, `payment_webhook_events`, `refunds`, `disputes`.
- Canonical success handler: `applyPaymentWebhook` for `order | course | campaign | ticket | subscription`.
- Endpoint: `POST /api/v1/payments/webhook` with signature header.
- UI honesty when disabled; admin revenue lines from verified payments only.
- Manual campaign payment verify for offline reconciliation.

### What env assumes today (not Paystack)

From `.env.example`:

- `PAYMENT_PROVIDER=none|payfast`
- `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY`, `PAYFAST_PASSPHRASE`
- `PAYMENT_WEBHOOK_SECRET`

**Paystack:** **NOT IMPLEMENTED** (no Paystack modules, env keys, or checkout session creators found under `src/`).

### Architecture needed before connecting Paystack (The Elite Crew Pty Ltd)

1. **Product decision:** Replace PayFast prep with Paystack, or support both behind `PAYMENT_PROVIDER`.
2. **Checkout starter:** Server-side initialize transaction for campaign / plan / order / ticket with `reference` = internal UUID + metadata `reference_type`.
3. **Callback + webhook:** Map Paystack signature/event model into `applyPaymentWebhook` (or adapter) — keep amount/currency checks.
4. **Idempotency:** Already partly there via `provider_event_id`; align with Paystack event IDs.
5. **Recurring memberships:** Not built — either one-shot renewals or Paystack subscriptions + renew webhooks.
6. **Refunds:** Local `requestRefund` / offline mark exists; wire to Paystack Refund API if required.
7. **Compliance:** Merchant entity, VAT invoices (`invoices` pages exist separately — verify tax treatment), PCI stays with Paystack.
8. **Enablement gate:** Do not flip `enabled: true` until sandbox charge + webhook + reconciliation test pass.

**Do not connect keys until this design is approved.**

---

## 13. Bugs and technical debt

- `paymentProviderStatus()` never returns `enabled: true` even if credentials exist (policy stub) — intentional honesty, but blocks go-live until rewritten.
- Webhook rows labelled provider `'sandbox'` regardless of real provider.
- Enterprise / Professional / Business Plus benefits incompletely differentiated (copy admits test pricing).
- Railway `railway.toml` deprecation deadline.
- Large `actions.ts` monolith — hard to navigate; not a functional bug.
- Content emptiness on some live verticals is a **content** gap, not necessarily a code bug.
- Accidental local `undefined/` dump path was previously ignored via `.gitignore` (keep out of git).

---

## 14. Missing features (relative to a “full SA digital news + community + paid ads” product)

- Paystack (or any) **live checkout**
- Recurring subscription billing
- Advertiser self-serve payment + invoicing pack
- Google/Facebook/Apple login (credentials)
- Web push delivery (VAPID)
- Dense original journalism / Main Editorial inventory (owner/editors)
- Full analytics product (beyond ad CTR helpers / admin counts)
- Multi-region HA DB (would require leaving single-node SQLite)

---

## 15. Recommended improvements and opportunities

1. Approve payment architecture (Paystack adapter + reference types) before coding.
2. Priority revenue path: **advertising campaigns** (already closest to a paid funnel).
3. Second: **business plans** with clear benefit differentiation (or simplify plan ladder).
4. Keep marketplace/tickets behind the same webhook discipline.
5. Editors: publish first Official / Main Editorial stories so the news product matches the platform promise.
6. Add OAuth only after provider apps + callbacks verified on production URL.
7. Schedule Railway IaC migration before platform deprecation date.
8. Formalise backup: volume snapshots + verified `BACKUP_OFFSITE_DIR`.

---

## 16. Prioritised development roadmap

### P0 — Safety & truth (keep)

- Maintain payment-disabled honesty until sandbox green.
- Keep single replica + volume backups.

### P1 — Paystack foundation (after approval)

- Env model for Paystack (secret names only in repo examples).
- Checkout session API + return URLs.
- Webhook adapter → existing `applyPaymentWebhook` semantics.
- Sandbox proof for **campaign** then **subscription**.

### P2 — Monetisation UX

- Advertiser pay CTA after approval.
- Plan upgrade paid path (replace preview).
- Admin reconciliation desk for Paystack references.

### P3 — Growth

- OAuth, VAPID, richer analytics, plan benefit real differentiation, optional Postgres if scale demands.

---

## Phase 8 — Testing evidence (this audit)

| Check | Result |
| --- | --- |
| `npm test` | **63/63 PASS** |
| Live health | **OK**, users **19** |
| Key public routes | **200** (account/admin anonymous **307**) |
| Plans honesty | **PASS** |
| Marketplace checkout notice | **PASS** |
| Operator logins | **PASS** on 26 Nov 2026 (`evidence/final-completion/login-parties.json`) — not re-beaten this run to avoid login rate limits |

---

## Assumptions vs facts

| Statement | Class |
| --- | --- |
| Site Online on Railway with SQLite volume | **Fact** |
| Paystack already integrated | **False** — not in codebase |
| Advertising can be submitted and approved in software | **Fact** |
| Advertising can take card payment today | **False** — BLOCKED |
| Business plans exist with ZAR test prices | **Fact** |
| Paid plans currently generate verified revenue automatically | **False** — preview/unpaid without provider |
| Department centralisation 32 desks × 3 editors | **Fact** (prior measured evidence) |
| Every city vertical is equally content-rich in production | **Assumption / unlikely** — many empty states |

---

## Final objective answer

Rustenburg Today is already a **professional-grade scaffold of a South African local news and city platform**: live, secured for browsing/accounts, rich in modules, with **honest payment gating**. To become a **fully operational paid** news/community business with The Elite Crew’s Paystack account, you primarily need: **(1)** a Paystack adapter on top of the existing payments tables/webhook model, **(2)** checkout UX for ads and memberships, **(3)** editor-supplied journalism, and **(4)** optional OAuth/push credentials — **not** a rewrite of the whole site.

**No implementation was started.** Await your review and approval of this audit before any Paystack work.
