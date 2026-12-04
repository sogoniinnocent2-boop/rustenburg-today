# Wave 1 completion register

**Branch:** `platform-completion/wave1`  
**Date:** 2026-12-04  
**Rule:** Unit / server-domain pass ≠ browser E2E PASS. Live payments and OAuth stay honest about production config.  
**No production deploy from this wave.**

| Feature | Status | Evidence | Remaining |
| --- | --- | --- | --- |
| Paystack (server + webhook mocks) | **PARTIAL** | Unit: `tests/paystack.test.ts` — init, signature, verify, provider status gates. Mock e2e: `tests/paystack-subscription-e2e.test.ts` — sandbox `payment_mode` + process-only `PAYSTACK_*` env, unpaid `personal_plus` → `initializePaystackPayment` → `charge.success` webhook → active + `period_end` + entitlement; duplicate webhook idempotent | Live/sandbox keys + successful real charge not proven this wave |
| Subscriptions / plans | **PASS** (unit + UI period_end) | `tests/subscriptions-cart-education.test.ts`; `listPlans` audiences in `tests/integration-routes.test.ts`; prod GET `/en/plans` 200 in `evidence/wave1-staging/integration-smoke.json`; plans “Your plans” + account billing show `period_end` + pay history (HTML, no PDF invoice) | Browser subscribe E2E; paid plan charge path |
| Cart | **PASS** (unit) / **PARTIAL** (browser) | Unit: cart add → unpaid order in `subscriptions-cart-education.test.ts`. Browser: `/en/cart` **404 on production** (branch route not deployed) — smoke `PARTIAL` | Deploy wave1; browser cart checkout E2E |
| Tickets QR / promo / early-bird | **PASS** (unit) | `tests/platform.test.ts` — `scanTicket`, promo `SAVE20`, early-bird `salesStart` windows; UI QR helper on tickets page | Browser scan/promo E2E; offline scanner product claim not made |
| Education hub | **PASS** (unit) / **PARTIAL** (browser) | Unit: challenges, certificates, typing/coding games, careers in `subscriptions-cart-education.test.ts`. Browser: `/en/education` **404 on production** | Deploy wave1; content fill; browser hub E2E |
| My Rustenburg | **PARTIAL** | Route + auth gate in codebase; local unauth GET **307** → sign-in (`browser-e2e-status.json`); production GET `/en/my` **404** (not deployed) | Staging deploy; authed hub browser proof |
| Finance (admin snapshot) | **PASS** (unit) | `tests/finance-checkout.test.ts`; admin gate asserted in `tests/integration-routes.test.ts` | Staging/admin UI E2E (needs staging service) |
| Payouts (obligation ledger) | **PASS** (unit) / **PARTIAL** (ops) | Owed obligations + `paid_offline` (audit note required) in `finance-checkout.test.ts` + `tests/refund-payout-reconcile.test.ts`; `listMyPayoutObligations` / seller + billing + My Rustenburg statements; organiser report `owedPayoutNetCents`; index on `(beneficiary_user_id, status)` in **0032**; beneficiary bank profile capture **0034** (`upsertPayoutBankProfile` / account seller form / admin masked summary) — not a Transfer | No Paystack Transfer / automatic bank payout — see settlement note below |
| Family slots (SafeTrack) | **PASS** (unit + UI) | Cap from `family_slots` entitlement; invite enforcement in `commercial.test.ts`; `householdSlotUsage` + SafeTrack Household panel shows used/remaining + plans CTA | Live browser household invite E2E on staging |
| Tourism / health empty CTAs | **PASS** (UI) | Empty section states CTA to `/{section}/new` with explicit labels (Add a tourism place / Add a health provider) | Content fill when operators publish listings |
| Ticket refund offline | **PASS** (unit qty=1 + multi-seat) / **PARTIAL** (provider) | `refund_requested` → admin `processTicketRefundOffline` → `requestRefund` + `markRefundProcessed` (`processed_offline`); multi-seat sets payment `partially_refunded` until last seat flips `refunded` (`tests/refund-payout-reconcile.test.ts`); finance desk UI | No Paystack refund API — bank/provider refund stays offline |
| School network pricing | **PASS** (unit) | `school_network` like enterprise: checkout closed at `price_cents=0` until admin `setPlanPrice`; assert in `tests/refund-payout-reconcile.test.ts` | Live subscribe browser E2E |
| SafeTrack | **PASS** (unit) | `tests/platform.test.ts` safetrack consent/SOS/emergency; journey check-in honesty | Mobile live location app still absent (documented product limit) |
| 32 desks (department assignments) | **PASS** (unit matrix) | `tests/department-matrix-32.test.ts` — each of 32 manageable desks assign-only `canPublishSection` + revoke; one news publish. Admin smoke: `tests/admin-publish-workflow.test.ts`. Catalog kinds remain **80** in `tests/desks.test.ts` | Do not confuse catalog (80) with department assignment matrix (32) |
| Event approval (organiser → admin) | **PASS** (unit) | `tests/admin-publish-workflow.test.ts` — organiser `createEvent` → `pending` (absent from `listEvents`) → admin `publishEvent` → `published` + public list. Staging path also in `tests/admin-workflow-staging.test.ts` | Browser E2E on staging |
| Community volunteer opportunities | **PASS** (UI link) | Community nav + support section link to `/jobs?kind=volunteer` (filter already on jobs page; no fake listings) | Content fill when organisers publish volunteer jobs |
| Reading club / study circle desks | **PASS** (empty CTA) | Desk kinds `reading` + `circle` exist; empty states now CTA to `#desk-add` / sign-in only — no invented content | Hosts publish real desk rows |
| Staging (Railway) | **PARTIAL** | Empty env `b659510c-…` exists. Probe `evidence/wave1-staging/staging-probe-2026-12-04.json`: **no** staging service instance, **no** volumes (`volume list` → `[]`). CLI 5.75 uses linked env for volumes; relinked to **production** after probe | Owner: create staging service instance (no prod volume), then `volume add -m /data`, set vars, deploy wave1 — see README / `BLOCKED.md` |
| Admin package counts | **PASS** (unit) | `financeSnapshot.subscriptionsByPlan` + finance Package management UI list active/unpaid/preview counts by plan | Staging admin UI E2E |
| Backups | **PASS** (local drill) / **BLOCKED** (offsite) | Local copies under `data/backups/`; restore drill `same:true` in `evidence/wave1-staging/restore-drill-log.txt` | Set durable `BACKUP_OFFSITE_DIR` — `evidence/wave1-staging/BLOCKED.md` |
| Browser E2E | **PARTIAL** (local unauth) / **SKIPPED** (staging auth) | Local warm `PORT=3017` journey: health/home/sign-in/plans/property **200**; `/en/my` + `/en/cart` **307** to sign-in — `evidence/wave1-staging/browser-e2e-status.json` status `partial`, `hardFails: []`. Default journey timeout now **20s** (cold Next first-compile). Service journey: `tests/browser-journey-local.test.ts`. Prod smoke still PARTIAL for undeployed wave1 routes | Authenticated browser E2E blocked until staging service+volume+URL; unit pass ≠ browser PASS |
| Property viewing / agent enquiry | **PASS** (unit) | `tests/property-viewing.test.ts` — slug page form wiring (`propertyVisitAction`, Request a viewing); published listing → `requestViewing` `requested`; stay request path | Browser viewing E2E on staging |
| Advertising create → unpaid → Paystack CTA | **PASS** (unit) | `tests/campaign-unpaid.test.ts` — `createCampaign` → `payment_status=unpaid` + `listAdvertiserCampaigns`; account tab wires `PaystackPayForm` `referenceType=campaign` | Live/sandbox charge not proven this wave |
| OAuth | **PASS** (unit honesty) / **BLOCKED** (live) | `tests/oauth.test.ts` — providers stay closed without credentials | Configure Google/Facebook/Apple apps; live link proof |
| Live payments | **BLOCKED** | Provider status unit tests require keys + `sandbox`/`live` mode; admin finance can flip `payment_mode` (`setPaymentModeSetting`; live needs type `LIVE`) but credentials stay env-only | Owner sets Paystack env + sandbox mode deliberately; no live charge this wave |
| Content | **PARTIAL** | Platform shell routes live; public-launch smoke noted empty official/news gaps; wave1 education/my/cart not on prod yet | Editorial fill; staging publish rehearsal; deploy wave1 surfaces |

## Smoke verdict (2026-12-04)

| Check | Result |
| --- | --- |
| Railway `staging` env create (no prod volume duplicate) | Created; next steps documented |
| Restore drill | PASS (`same: true`, ~0.07s) |
| `BACKUP_OFFSITE_DIR` | UNSET → BLOCKED for offsite |
| Integration routes test (`ensureReady`) | PASS (3/3) |
| Browser/public smoke | PARTIAL (health/home/plans OK; education/my/cart not on production) |
| Auth journey (`wave1-auth-journey.mjs` / `browser-e2e-status.json`) | PARTIAL on local warm PORT (unauth GETs); SKIPPED without PORT; staging auth still blocked |
| Property viewing request | PASS (unit + slug form inventory) |
| Campaign unpaid + Paystack CTA wiring | PASS (unit) |

## Payout settlement note (honest) — remains for REAL Paystack Transfer

Obligation rows and `paid_offline` are **not** provider payouts. Still required before claiming automatic bank settlement:

1. **Paystack Transfer (or similar)** — create recipient (bank / subaccount), initiate transfer for owed nets, persist provider transfer id + webhook status.  
2. **Beneficiary bank details** — **partially done:** `payout_bank_profiles` (**0034**) + offline review flag **0035** (`unverified` / `reviewed_offline`; seller edits reset). Still missing: Paystack recipient id, provider KYC, and refusal to Transfer without verified profile.  
3. **Status model** — **partially reserved:** migration **0036** adds `provider_transfer_id` / `transfer_status` / `transfer_updated_at`; `schedulePaystackTransfer` returns **501** (honest). UI labels recognize `transfer_*`. Runtime still only writes `owed` / `paid_offline` / `cancelled`.  
4. **Idempotency & reconciliation** — one transfer per obligation (or batched settlement run), admin retry, financeSnapshot totals for in-flight transfers.  
5. **Ops cutover** — live `payment_mode`, Paystack Transfer enablement on the merchant, balance funding, then deliberate move off offline EFT + `markPayoutObligationPaidOffline`.

Until those land, UI and admin copy must keep saying bank transfer is **offline**.

## Blocker list (owner)

1. **Staging usable deploy** — create staging **service instance** first (env alone is empty), then attach **new empty** volume + staging-only secrets; never bind `rustenburg-today-volume`.
2. **`BACKUP_OFFSITE_DIR`** — configure durable offsite path and verify scheduled backup lands there.
3. **Live / sandbox payments** — explicit Paystack enablement (not done this wave).
4. **OAuth apps** — credentials + live link proof.
5. **Authenticated browser E2E** — blocked on staging readiness; unit pass is not a substitute.
6. **Production deploy of wave1 routes** — `/en/education`, `/en/my`, `/en/cart` still 404 on live site (no production deploy from this wave).
7. **Automatic payouts** — ledger stubs only; Transfer API not implemented.
