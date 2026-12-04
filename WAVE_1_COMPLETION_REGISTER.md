# Wave 1 completion register

**Branch:** `platform-completion/wave1`  
**Date:** 2026-12-04  
**Rule:** Unit / server-domain pass ≠ browser E2E PASS. Live payments and OAuth stay honest about production config.  
**No production deploy from this wave.**

| Feature | Status | Evidence | Remaining |
| --- | --- | --- | --- |
| Paystack (server + webhook mocks) | **PARTIAL** | Tip `dddeb45`+ : callback host + safe provider-status. JSON `auth/login`, `plans/subscribe|cancel`, `payments/mine` for staging E2E. `scripts/staging-sandbox-charge.mjs` app-bound charge + webhook matrix (dup/invalid/fail/amount/currency). Staging public key + `PAYMENT_MODE=sandbox` set; Transfer stays false | Real sandbox charge **BLOCKED** until owner sets `PAYSTACK_SECRET_KEY` + `PAYSTACK_WEBHOOK_SECRET` (recheck probe) |
| Subscriptions / plans | **PASS** (unit + UI period_end) | `tests/subscriptions-cart-education.test.ts`; `listPlans` audiences in `tests/integration-routes.test.ts`; prod GET `/en/plans` 200 in `evidence/wave1-staging/integration-smoke.json`; plans “Your plans” + account billing show `period_end` + pay history (HTML, no PDF invoice) | Browser subscribe E2E; paid plan charge path |
| Cart | **PASS** (unit) / **PARTIAL** (browser) | Unit: cart add → unpaid order. Staging GET `/en/cart` **307** → sign-in. Production still **404** (no prod deploy) | Authed cart checkout E2E on staging; sandbox charge |
| Tickets QR / promo / early-bird | **PASS** (unit) | `tests/platform.test.ts` — `scanTicket`, promo `SAVE20`, early-bird `salesStart` windows; UI QR helper on tickets page | Browser scan/promo E2E; offline scanner product claim not made |
| Education hub | **PASS** (unit + staging smoke) | Unit suite + staging GET `/en/education` **200** | Content fill; authed hub browser E2E |
| My Rustenburg | **PARTIAL** | Staging unauth GET `/en/my` **307** → sign-in; hub now shows cart/unpaid/applications/alerts + viewing requests; production still **404** | Authed hub browser proof once staging admin creds known |
| Finance (admin snapshot) | **PASS** (unit) | `tests/finance-checkout.test.ts`; admin gate asserted in `tests/integration-routes.test.ts` | Staging/admin UI E2E (needs staging service) |
| Payouts (obligation ledger) | **PASS** (unit) / **PARTIAL** (ops) | Obligations + reconcile + bank profile **0034/0035**; Transfer columns **0036** + recipient code **0037**; `inspectPaystackTransferCapability`; gated ZA `basa` Transfer workflow behind `PAYSTACK_TRANSFERS_ENABLED` (default off → **501**) | Owner must authorise Transfer flag + secrets before any real payout API call |
| Family slots (SafeTrack) | **PASS** (unit + UI) | Cap from `family_slots` entitlement; invite enforcement in `commercial.test.ts`; `householdSlotUsage` + SafeTrack Household panel shows used/remaining + plans CTA | Live browser household invite E2E on staging |
| Tourism / health empty CTAs | **PASS** (UI) | Empty section states CTA to `/{section}/new` with explicit labels (Add a tourism place / Add a health provider) | Content fill when operators publish listings |
| Ticket refund offline | **PASS** (unit qty=1 + multi-seat) / **PARTIAL** (provider) | `refund_requested` → admin `processTicketRefundOffline` → `requestRefund` + `markRefundProcessed` (`processed_offline`); multi-seat sets payment `partially_refunded` until last seat flips `refunded` (`tests/refund-payout-reconcile.test.ts`); finance desk UI | No Paystack refund API — bank/provider refund stays offline |
| School network pricing | **PASS** (unit) | `school_network` like enterprise: checkout closed at `price_cents=0` until admin `setPlanPrice`; assert in `tests/refund-payout-reconcile.test.ts` | Live subscribe browser E2E |
| SafeTrack | **PASS** (unit) | `tests/platform.test.ts` safetrack consent/SOS/emergency; journey check-in honesty | Mobile live location app still absent (documented product limit) |
| 32 desks (department assignments) | **PASS** (unit matrix) | `tests/department-matrix-32.test.ts` — each of 32 manageable desks assign-only `canPublishSection` + revoke; one news publish. Admin smoke: `tests/admin-publish-workflow.test.ts`. Catalog kinds remain **80** in `tests/desks.test.ts` | Do not confuse catalog (80) with department assignment matrix (32) |
| Event approval (organiser → admin) | **PASS** (unit) | `tests/admin-publish-workflow.test.ts` — organiser `createEvent` → `pending` (absent from `listEvents`) → admin `publishEvent` → `published` + public list. Staging path also in `tests/admin-workflow-staging.test.ts` | Browser E2E on staging |
| Community volunteer opportunities | **PASS** (UI link) | Community nav + support section link to `/jobs?kind=volunteer` (filter already on jobs page; no fake listings) | Content fill when organisers publish volunteer jobs |
| Reading club / study circle desks | **PASS** (empty CTA) | Desk kinds `reading` + `circle` exist; empty states now CTA to `#desk-add` / sign-in only — no invented content | Hosts publish real desk rows |
| Staging (Railway) | **PASS** | Service `rustenburg-today-staging` + empty volume `/data` + sandbox vars + domain; deploy `33455993-…` SUCCESS for tip `edcbef3`; health 200; `transfersEnabled=false` on provider-status | Paystack secrets still owner-only; no production deploy |
| Admin package counts | **PASS** (unit) | `financeSnapshot.subscriptionsByPlan` + finance Package management UI list active/unpaid/preview counts by plan | Staging admin UI E2E |
| Backups | **PASS** (restore drill) / **PARTIAL** (durable DR) | Restore drill PASS; same-volume staging flag; S3/R2 upload path in `backup-s3.ts` + `npm run backup` | Owner must set `BACKUP_S3_*` (no second disk on ops host) |
| Browser E2E | **PASS** (staging authed) / **PARTIAL** (paid checkout) | `staging-auth-journey.mjs` **pass** — JSON login, `/en/my` `/en/cart` `/en/admin/finance` `/en/plans` 200 with `rt_session`. `staging-commerce-smoke.mjs` **pass** — tickets/cart/plans/books/finance/billing + `payments/mine` | Genuine sandbox charge + webhook matrix still blocked on secrets |
| Property viewing / agent enquiry | **PASS** (unit) | Intake + owner notify + `listOwnerViewingRequests` / `respondToViewingRequest` (scheduled/declined); account Listings tab; stay request notifies owner | Browser viewing E2E on staging |
| Advertising create → unpaid → Paystack CTA | **PASS** (unit) | `tests/campaign-unpaid.test.ts` — `createCampaign` → `payment_status=unpaid` + `listAdvertiserCampaigns`; account tab wires `PaystackPayForm` `referenceType=campaign` | Live/sandbox charge not proven this wave |
| OAuth | **PASS** (unit honesty) / **BLOCKED** (live) | `tests/oauth.test.ts` — providers stay closed without credentials | Configure Google/Facebook/Apple apps; live link proof |
| Live payments | **BLOCKED** | Provider status unit tests require keys + `sandbox`/`live` mode; admin finance can flip `payment_mode` (`setPaymentModeSetting`; live needs type `LIVE`) but credentials stay env-only | Owner sets Paystack env + sandbox mode deliberately; no live charge this wave |
| Content | **PARTIAL** | Platform shell routes live; public-launch smoke noted empty official/news gaps; wave1 education/my/cart not on prod yet | Editorial fill; staging publish rehearsal; deploy wave1 surfaces |

## Smoke verdict (2026-12-04)

| Check | Result |
| --- | --- |
| Railway staging service + empty volume + deploy | PASS (`e8249196-…` SUCCESS) |
| Staging health + education/plans | PASS (200) |
| Staging my/cart auth gate | PASS (307 → sign-in) |
| Restore drill | PASS (`same: true`) |
| `BACKUP_OFFSITE_DIR` | Configured with same-volume honesty where no second disk |
| Integration routes test (`ensureReady`) | PASS |
| Real Paystack sandbox charge | BLOCKED (secrets — `secretKeyConfigured=false`, `webhookSigningSecretConfigured=false`) |
| Authenticated staging E2E | PASS (`276aa3d` / deploy `6381f78e`) |
| Property viewing request | PASS (unit + slug form inventory) |
| Campaign unpaid + Paystack CTA wiring | PASS (unit) |

## Payout settlement note (honest)

Obligation rows and `paid_offline` are **not** provider payouts. Transfer workflow code exists for ZA `basa` recipients but stays **off**:

1. Set `PAYSTACK_TRANSFERS_ENABLED=true` only after owner authorises a sandbox transfer test.  
2. Requires `PAYSTACK_SECRET_KEY`, reviewed_offline bank profile with `bank_code`, migration **0037** `provider_recipient_code`.  
3. Default path: `schedulePaystackTransfer` → **501** via `inspectPaystackTransferCapability` blockers.  
4. Offline EFT + `markPayoutObligationPaidOffline` remains the supported settlement path.

## Blocker list (owner)

1. **Paystack staging secrets** — set `PAYSTACK_SECRET_KEY` + `PAYSTACK_WEBHOOK_SECRET`; register staging webhook/callback URLs.
2. **Durable different-disk offsite** — point `BACKUP_OFFSITE_DIR` at another disk/object store when available.
3. **OAuth apps** — credentials + live link proof.
4. **Authenticated browser E2E + sandbox checkout** — after secrets.
5. **Production deploy of wave1** — not this wave (no prod deploy until release verification).
6. **Automatic payouts** — keep `PAYSTACK_TRANSFERS_ENABLED=false` until authorised.
