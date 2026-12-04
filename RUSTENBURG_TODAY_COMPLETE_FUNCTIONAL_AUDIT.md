# Rustenburg Today — Complete Functional Testing, Bug Discovery & Repair Roadmap

**Wave:** 1 — Discover (investigation only)  
**Audit date:** 3 December 2026 (SAST)  
**Branch / commit:** `main` @ `df302f2` (`Save remaining reports, evidence, and docs…`)  
**Production:** https://www.rustenburgtoday.co.za · Railway Online · deploy `6888e7cf`  
**Health:** `{ ok: true, database: "ok", users: 19 }`  
**Staging:** **None found** — only production Railway environment  
**Local DB available:** `data/rustenburg.db` present; no `.env.local` in workspace for a full local app session in this run  

**Evidence folder:** `evidence/functional-audit/`  
- `route-smoke.json` — 113-route read-only smoke  
- `prod-content-counts.json` — read-only SQLite counts on `/data`  

**Constraints honoured:** No production code changes; no fake public ads/orders/payments; no secret exposure; no destructive security tests; no deletion of production content.

**Status vocabulary:** FULLY VERIFIED · WORKING WITH LIMITATIONS · IMPLEMENTED / NOT VERIFIED · PARTIALLY WORKING · BROKEN · NOT IMPLEMENTED · BLOCKED · CONTENT ISSUE

---

## 1. Environment & safe test plan

| Item | Finding |
| --- | --- |
| Git | Clean tracking of `origin/main` at audit start for committed tree; audit scripts/evidence may be local-only until committed |
| Deploy | Single production service + `/data` volume |
| Staging | **NOT IMPLEMENTED** — mutations that create public records must wait for staging or stay local/`npm test` |
| Safe in production | Anonymous GET routes, auth redirects, health, search GET, HTML honesty checks, read-only DB counts via SSH |
| Unsafe / deferred | Registering throwaway users that pollute prod, creating businesses/ads/orders, admin publish/delete, payment attempts |

**Unit regression (local):** `npm test` → **63/63 PASS** (3 Dec 2026).

---

## 2. Production content reality (read-only DB)

From `evidence/functional-audit/prod-content-counts.json`:

| Metric | Count | Implication |
| --- | --- | --- |
| Active users | **4** | Health reports `users: 19` → likely all statuses; **health metric is easy to misread** |
| Published non-demo articles | **8** | Some journalism/desk content exists |
| Demo articles | **0** | Good — demos not inflating public lists |
| Desk assignments | **96** (3 users × 32) | Central desk model intact |
| Businesses / products / jobs / events | **0** | Directories empty |
| Live / pending campaigns | **0 / 0** | No ads running |
| Verified payments / orders / plans | **0** | No money flow exercised |
| Community posts / podcasts / videos / properties | **0** | Verticals empty |

**Conclusion:** Much of the site **loads correctly but shows empty states**. That is often **CONTENT ISSUE**, not a broken route — but it fails the owner expectation of “everything working with accurate information” until editors/businesses populate data.

---

## 3. Route smoke results

**Suite:** 113 paths (`scripts/functional-audit-smoke.mjs`)  
**Result:** 71 × 200 · 40 × 307 (expected auth gates) · 2 transient network failures  

### Transient failures (retried successfully)

| Path | First result | Retry |
| --- | --- | --- |
| `/en/food` | timeout | **200** |
| `/en/sports` | ECONNRESET | **200** |

→ Treated as **WORKING WITH LIMITATIONS** (occasional slow/unstable responses), not permanent breakage.

### Expected auth redirects (307) — FULLY VERIFIED gates

- `/en/account`, `/en/admin`, `/en/safetrack/desk` → sign-in  
- `/en/desk` → `/en/department`  
- All `/en/{section}/new` create forms → sign-in with `next=`  

### Broken / missing route

| ID | Path | Status | Severity |
| --- | --- | --- | --- |
| **RT-F-001** | `/en/contact` | **404** | Medium |

Support content lives under `/en/support` (200). No dedicated contact page.

### Public sections returning 200 (after retries)

news, community, podcasts, tv, radio, music, talent, marketplace, jobs, learn, events, business, advertising, property, **food**, **sports**, youth, support, transport, tourism, health, voice, deals, competitions, history, services, agriculture, faith, family, technology, productivity, notices, creators, map, briefing, ask + special pages (plans, search, k53, legal, about, media, safetrack public, department login hub, etc.).

---

## 4. Feature coverage table (behaviour, not just HTTP 200)

| Area | Status | Notes |
| --- | --- | --- |
| Homepage load + search UI + Official/Advertise CTAs | **FULLY VERIFIED** | HTML signals present; empty ad copy present |
| News browse | **WORKING WITH LIMITATIONS** | Page large; wire/story signals present; OAuth “missing client” text also appears on news (RT-F-010) |
| Search `?q=rustenburg` | **FULLY VERIFIED** | 200 |
| Section empty states | **CONTENT ISSUE** | Most verticals 0 records |
| Marketplace browse | **WORKING WITH LIMITATIONS** | Checkout honesty shown; no listings |
| Advertising catalogue | **WORKING WITH LIMITATIONS** | Products page loads; checkout/payment **BLOCKED** |
| Business plans | **WORKING WITH LIMITATIONS** | Plans + preview honesty; paid path **BLOCKED** |
| Auth email/password | **IMPLEMENTED** (prior FULLY VERIFIED 26 Nov) | Not re-beaten this wave (rate limit risk) |
| OAuth Google/Facebook/Apple | **BLOCKED** | Credentials missing |
| Department desks | **IMPLEMENTED** | Assignments 96; login hub 200 for anonymous |
| Admin dashboard | **IMPLEMENTED / NOT VERIFIED** this wave | Gate verified; deep tab ops deferred (would mutate or need staging) |
| Payments / Paystack | **NOT IMPLEMENTED** / **BLOCKED** | No Paystack; PayFast prep only; provider disabled |
| Contact page | **BROKEN / NOT IMPLEMENTED** | `/en/contact` 404 |
| Web push | **BLOCKED** | VAPID |
| Unit domain logic | **FULLY VERIFIED** | 63/63 tests |

---

## 5. Findings register

### RT-F-001 — Contact URL missing
- **Feature/page:** Contact / support · Visitor  
- **Expected:** `/en/contact` or clear footer contact destination  
- **Actual:** **404**  
- **Severity:** Medium  
- **Fix:** Add page or redirect to `/en/support` / mailto; update nav/footer  
- **Evidence:** Live GET 404  

### RT-F-002 — No staging environment
- **Feature:** QA process  
- **Expected:** Safe place to test creates/publishes  
- **Actual:** Production only  
- **Severity:** High (process)  
- **Fix:** Railway staging service + separate volume **or** strict local-only mutation policy  
- **Evidence:** `railway status` single environment  

### RT-F-003 — Health `users` count vs active users
- **Feature:** `/api/v1/health`  
- **Expected:** Clear metric definition  
- **Actual:** Health `users: 19` vs active `4`  
- **Severity:** Low  
- **Fix:** Document or expose `users_active` / `users_total`  
- **Evidence:** health JSON + `prod-content-counts.json`  

### RT-F-004 — Empty business directory / marketplace / jobs / events
- **Feature:** City verticals · All roles  
- **Expected:** Usable local information  
- **Actual:** **0** published businesses, products, jobs, events, properties, posts, podcasts, videos  
- **Severity:** High for product usefulness · **CONTENT ISSUE** (code routes work)  
- **Fix:** Editorial/business onboarding; seed only with owner-approved real data  
- **Evidence:** DB counts; section pages 200 with empty-ish signals  

### RT-F-005 — Advertising cannot complete paid journey
- **Feature:** Advertiser checkout  
- **Expected:** Pay → verify → live  
- **Actual:** Workflow code exists; provider **disabled**; 0 campaigns  
- **Severity:** High (revenue) · **BLOCKED** + **PARTIALLY WORKING**  
- **Files:** `src/server/commerce.ts`, `src/server/payments.ts`, `.env.example`  
- **Evidence:** counts; plans/marketplace honesty; prior technical audit  

### RT-F-006 — Business plans are preview-only
- **Feature:** `/en/plans`  
- **Expected:** Paid membership activation  
- **Actual:** Payment mode disabled → **preview** (explicit UI)  
- **Severity:** High (revenue) · **WORKING WITH LIMITATIONS**  
- **Evidence:** Live plans HTML honesty; `commercial.ts`  

### RT-F-007 — Marketplace checkout non-operational by design
- **Feature:** Orders  
- **Expected:** Card/wallet pay  
- **Actual:** Notice: checkout not active; browser pay refused in API  
- **Severity:** High if marketed as marketplace · **WORKING WITH LIMITATIONS**  
- **Evidence:** Live marketplace notice; tests `orders and campaigns do not go live from the browser`  

### RT-F-008 — OAuth social login non-operational
- **Feature:** Sign-in/up  
- **Expected:** Google/Facebook/Apple  
- **Actual:** Missing credentials messaging  
- **Severity:** Medium · **BLOCKED**  
- **Evidence:** smoke `oauthBlockedPages`; tests  

### RT-F-009 — Web Push non-operational
- **Feature:** Notifications  
- **Expected:** Browser push  
- **Actual:** VAPID unset  
- **Severity:** Low–Medium · **BLOCKED**  

### RT-F-010 — OAuth “missing client” copy surfaces on News
- **Feature:** `/en/news`  
- **Expected:** News-only messaging  
- **Actual:** Smoke flagged oauth-missing pattern on news HTML  
- **Severity:** Low · possible **CONTENT ISSUE** / layout bleed from shared chrome  
- **Evidence:** `route-smoke.json` oauth list includes `/en/news`; news HTML `missingClient: true`  

### RT-F-011 — Thin original journalism inventory
- **Feature:** Official Stories / Main Editorial / desks  
- **Expected:** Regular local journalism  
- **Actual:** Only **8** published non-demo articles; many desks with nothing to show  
- **Severity:** High for news brand · **CONTENT ISSUE**  
- **Evidence:** DB counts; prior launch report  

### RT-F-012 — Intermittent slow/failed section loads
- **Feature:** `/en/food`, `/en/sports`  
- **Expected:** Reliable 200  
- **Actual:** Timeout / reset once; OK on retry  
- **Severity:** Medium · **WORKING WITH LIMITATIONS**  
- **Fix:** Profile slow queries/SSR; caching; monitor Railway latency  

### RT-F-013 — Create flows untested end-to-end in production
- **Feature:** `/{section}/new`, ads submit, admin CMS publish  
- **Expected:** Full journey verification  
- **Actual:** Auth redirect verified only; create/publish **NOT VERIFIED** in prod (policy)  
- **Severity:** High gap in assurance · covered partly by **63** unit tests  
- **Fix:** Staging + Wave 3–5 authenticated tests  

### RT-F-014 — Admin tab operations not exercised this wave
- **Feature:** All admin desks  
- **Expected:** Create/edit/publish/approve verified live  
- **Actual:** Login gate only; deep ops **IMPLEMENTED / NOT VERIFIED**  
- **Severity:** High assurance gap  
- **Mitigation:** Prior login-parties PASS for admin UI presence (26 Nov)  

### RT-F-015 — No Paystack integration
- **Feature:** Payments Wave 7  
- **Expected:** Elite Crew Paystack merchant  
- **Actual:** **NOT IMPLEMENTED** (PayFast env stubs only)  
- **Severity:** Blocker for paid ads/plans · intentional until Wave 7  

### RT-F-016 — Recurring subscription billing absent
- **Feature:** Plans renewals  
- **Expected:** Monthly billing  
- **Actual:** One-shot/webhook activation model; no renew cron  
- **Severity:** Medium · **NOT IMPLEMENTED**  

### RT-F-017 — Professional / Business Plus benefits undifferentiated
- **Feature:** Plans copy  
- **Expected:** Clear tier value  
- **Actual:** Seed text admits same tools as Growth at test prices  
- **Severity:** Low · **CONTENT ISSUE** / product design  

---

## 6. Broken / limited buttons & forms inventory

> Production mutation forms were **not** submitted. Classification mixes live HTML, code inspection, and unit tests.

| Control | Page | Expected | Actual / confidence | Result |
| --- | --- | --- | --- | --- |
| Homepage search submit | `/en` | Search results | Form present; search route 200 with query | **FULLY VERIFIED** (GET path) |
| Sign-in email/password | `/en/auth/sign-in` | Session | Prior prod PASS; not retested this wave | **IMPLEMENTED** |
| Google/Apple/Facebook buttons | Auth | OAuth | Blocked / missing credentials | **BLOCKED** |
| Subscribe official news | Home/News | Alert pref | Code + unit tests; live submit not done | **IMPLEMENTED / NOT VERIFIED** live |
| Advertise CTA | Home | `/advertising` | Link present | **FULLY VERIFIED** presence |
| Plan “Use as preview” | `/en/plans` | Preview sub | Intended when payments off | **WORKING WITH LIMITATIONS** |
| Marketplace order pay | Product | Paid order | Disabled / refused | **BLOCKED** |
| Campaign pay | Advertising | Provider checkout | No provider checkout UI | **NOT IMPLEMENTED** |
| `/section/new` forms | Many | Create record | Redirect anonymous to sign-in | Gate **FULLY VERIFIED**; submit **NOT VERIFIED** |
| Admin Assign all desks | Admin | Assignments | Prior PASS; not re-run | **IMPLEMENTED** |
| Contact link (if any → `/contact`) | Global | Contact page | **404** | **BROKEN** |
| Theme / locale controls | Chrome | Preference cookies | Code exists; not pixel-tested this wave | **IMPLEMENTED / NOT VERIFIED** |
| DeskSwitcher | Department desk | Navigate desks | Code + prior access matrix | **IMPLEMENTED** |
| Password reset | `/auth/forgot` | Email token | Depends on SMTP; form loads | **WORKING WITH LIMITATIONS** |

---

## 7. User journey results

### A. Visitor — PARTIALLY WORKING
Browse home/news/sections/search/legal: **mostly FULLY VERIFIED** loads. Information depth **CONTENT ISSUE**. Contact **BROKEN**.

### B. Registered user — IMPLEMENTED / NOT VERIFIED (this wave)
Register/login/profile/privacy: strong unit coverage + prior prod login; **no new prod account created**.

### C–E. Business / advertiser / job seeker — PARTIALLY WORKING / CONTENT ISSUE / BLOCKED
Screens exist; catalogues empty; paid steps blocked; create requires auth (not exercised in prod).

### F. Admin / editor — PARTIALLY WORKING
Gate works; desks assigned; deep CMS/moderation **NOT VERIFIED** live this wave without staging.

---

## 8. Admin dashboard findings

| Tab | Live deep test | Assessment |
| --- | --- | --- |
| Auth gate | Yes | **FULLY VERIFIED** |
| CMS / news / ingest / coverage / editorial / hero / topfive / media / reports / complaints / jobs / ads / radio / homepage / weather / departments | No (prod safety) | **IMPLEMENTED / NOT VERIFIED** |
| Campaign approve / manual pay verify | Code review | **IMPLEMENTED**; unused (0 campaigns) |
| Cannot mark orders paid in UI | Code + copy | **FULLY VERIFIED** design constraint |

---

## 9. Backend & database findings

- Server Actions are the primary mutation bus (`actions.ts`) — large surface.  
- API webhook payment path exists; browser pay rejected.  
- SQLite single-node constraint remains.  
- Relationships for ads/orders/plans are coherent in schema.  
- **Empty tables** dominate non-news verticals.  
- Desk stories stored as `articles.department_slug` (not a separate `department_stories` table).

---

## 10. Security & reliability (non-destructive)

| Check | Result |
| --- | --- |
| Admin/account require auth | **FULLY VERIFIED** |
| Create URLs require auth | **FULLY VERIFIED** |
| Login rate limit exists | **IMPLEMENTED** (prior evidence) |
| Password hashing scrypt | **IMPLEMENTED** |
| Payment not set from browser | **FULLY VERIFIED** (code + tests) |
| XSS/injection pen-test | **NOT VERIFIED** (out of scope for prod) |
| Backup volume copies | **IMPLEMENTED** historically |

No Critical security exploit confirmed in this wave. Largest reliability risks: **no staging**, **payment disabled**, **content emptiness**, **occasional slow pages**.

---

## 11. Mobile / desktop

| Check | Result |
| --- | --- |
| Desktop HTTP content | **FULLY VERIFIED** for smoked routes |
| Mobile viewport / real device / Edge vs Chrome matrix | **NOT VERIFIED** this wave |
| Overflow CSS safeguards | **IMPLEMENTED** (prior launch) |

---

## 12. Working vs broken summary

### Working (verified enough to trust for browse)
- Production uptime/health, HTTPS, most public routes, auth gates, search, legal, k53, plans/marketplace honesty, department login page, robots/sitemap, unit test suite, desk assignment data model.

### Broken / missing
- `/en/contact` 404  
- Paystack (absent)  
- Live paid checkout  
- Staging  

### Partially working / limited
- Ads & plans funnels without payment  
- OAuth / push  
- News/product experience with sparse content  
- Intermittent slow sections  

### Incorrect / missing information
- Empty directories presented as live city sections  
- Health user count ambiguity  
- Plan tier benefit sameness  
- Possible OAuth messaging bleed on News  

---

## 13. Prioritised repair roadmap

### P0 — Critical
- None newly confirmed as active exploits.  
- **Process P0:** Stand up **staging** before Wave 2–5 mutation testing (RT-F-002).

### P1 — High
1. Staging + authenticated journey harness (RT-F-013, RT-F-014)  
2. Content programme for news + priority verticals (RT-F-004, RT-F-011) — owner task  
3. Payment architecture approval → Wave 7 Paystack (RT-F-005, RT-F-006, RT-F-007, RT-F-015)  
4. Investigate intermittent section latency (RT-F-012)

### P2 — Medium
1. Fix/redirect **contact** (RT-F-001)  
2. Clean OAuth messaging on News (RT-F-010)  
3. Clarify health metrics (RT-F-003)  
4. Plan tier copy/benefits (RT-F-017)  
5. Forgot-password SMTP proof on staging  

### P3 — Low
- Mobile screenshot matrix  
- Push (VAPID) when ready  
- Recurring billing design (RT-F-016)

### Separate: owner decisions / credentials
- Paystack keys (Wave 7 only after workflows ready)  
- Google/Facebook/Apple apps  
- VAPID  
- Real journalism & business listings  
- Whether marketplace sells before payments go live  

---

## 14. Estimated effort (after approval)

| Wave | Scope | Effort (indicative) |
| --- | --- | --- |
| 2 Critical | Staging + metric/latency triage | 1–3 days |
| 3 Website | Contact, messaging bleed, empty-state UX clarity | 2–4 days |
| 4 Admin | Authenticated admin E2E on staging + fixes | 3–7 days |
| 5 Business | Business/ad/plan journeys without money | 3–7 days |
| 6 Verification | Full regression + smoke | 2–4 days |
| 7 Payments | Paystack adapter + sandbox proof | 5–10 days |

---

## 15. Untested areas (explicit)

- Every admin write path on production  
- Real registration email delivery in this session  
- Password reset email round-trip  
- File upload pipelines  
- Individual article slug pages for all 8 articles  
- Pagination/filters where lists are empty  
- Real mobile browsers / Edge vs Chrome visual QA  
- Concurrent session / CSRF browser matrix  
- SafeTrack authenticated desk operations  
- Ticket purchase, invoices, appointments deep flows  
- Translation accuracy AF/TN across all strings  

---

## 16. Final delivery checklist

1. This report — `RUSTENBURG_TODAY_COMPLETE_FUNCTIONAL_AUDIT.md`  
2. Working features — §12 / coverage table  
3. Broken features — RT-F-001, payment/OAuth gaps  
4. Partial features — ads/plans/marketplace/news depth  
5. Incorrect/missing info — empty verticals, health users, plan copy  
6. Button/form inventory — §6  
7. Admin findings — §8  
8. Backend/DB — §9 + counts JSON  
9. Security — §10  
10. Mobile/desktop — §11  
11. Evidence — `evidence/functional-audit/`  
12. Roadmap — §13  
13. Effort — §14  
14. Owner credentials/decisions — §13  

---

## Wave status

| Wave | Status |
| --- | --- |
| **1 Discover** | **COMPLETE** (this document) |
| 2–6 Repairs | **Awaiting your approval** |
| 7 Payments | **Blocked until workflows ready + approval** |

**Expectation check:** The platform is **operational as a gated city shell with working navigation and desks**, but it is **not yet “every intended feature working with rich accurate information.”** Most failures are **empty content**, **missing staging**, and **intentionally disabled payments/OAuth** — plus a concrete **contact 404**. Hiding those would be dishonest; they are listed for repair waves after you approve.


---

## 17. Founder investigation � remove K53 naming (4 Dec 2026)

**Status:** INVESTIGATION ONLY � no product code or data mutated.  
**Target public brand:** **Elite Learner's Licence Practice**  
**Target description:** Prepare for your South African learner's licence test with practice questions and learning materials.  
**Evidence:** `evidence/functional-audit/k53-rename-inventory.json` (+ local/prod DB probes)

### 17.1 What exists today

| Surface | Finding |
| --- | --- |
| Public page | `/[locale]/k53` live (prod 200) � heading **K53 practice** |
| Alternate URL | `/[locale]/practice/k53` live (prod 200) � same track |
| Features directory | Card **K53 practice** ? `/k53` |
| Plans / tutors / productivity | Copy mentions **K53 practice** / **K53 notes** |
| Admin / desk UI | **No K53 strings found** |
| Sitemap | **`/k53` not listed** in `src/app/sitemap.ts` / live sitemap |
| Page `<title>` metadata | Generic site title only � no dedicated K53 SEO title |
| Images / logos | **None** under `public/` |
| External K53 integrations | **None found** |
| i18n dictionary | **No** dedicated K53 keys |

### 17.2 Code / data identifiers (breakage-relevant)

| Kind | Location | Value |
| --- | --- | --- |
| Route folder | `src/app/[locale]/k53/page.tsx` | URL slug `k53` |
| Track enum | `src/server/commercial.ts` `PRACTICE_TRACKS` | `"k53"` |
| Server action | `src/server/actions.ts` `practiceAction` | default track + redirect `/k53` |
| DB column | `practice_questions.track` / `practice_attempts.track` | TEXT `"k53"` |
| Question PKs | seed in `src/server/db.ts` | `k53-side`, `k53-red`, `k53-stop`, `k53-urban` |
| Free plan summary | `commercial_plans` row `free` | contains �K53 practice� (seeded; live in prod) |
| Tests | `tests/commercial.test.ts` | `markPractice(..., "k53", ...)` |
| Smoke / static export | `scripts/functional-audit-smoke.mjs`, `scripts/export-firebase-static.mjs` | `/k53`, `/practice/k53` |

### 17.3 Database reality (read-only)

| Env | `practice_questions` track=`k53` | `practice_attempts` track=`k53` | Free plan K53 copy |
| --- | --- | --- | --- |
| Local `data/rustenburg.db` | **4** | **0** | **yes** |
| Production `/data/rustenburg.db` | **4** | **0** | **yes** |

**Implication:** Renaming public brand will not wipe progress today (attempts empty), but question rows and future attempts must still be preserved. Changing seed SQL alone will **not** rewrite the already-stored free-plan summary � a one-time `UPDATE` is required in the repair wave.

### 17.4 Breakage / migration risks

1. **Bookmarks & internal links** � `/en/k53` and `/en/practice/k53` are linked from Features and productivity; removing without redirects breaks them.  
2. **Saved progress** � stored as `practice_attempts.track`; currently empty, but keep track value or migrate with `UPDATE` (never delete).  
3. **Search indexing** � not in sitemap now; still exposed via Features and any external shares.  
4. **DB plan copy** � stale �K53 practice� text survives seed-only edits.  
5. **No admin CMS surface** for this track � rename is code + DB UPDATE, not an editor toggle.

### 17.5 Recommended safe migration (repair wave � not started)

1. Add public route under Rustenburg Today branding: **Elite Learner's Licence Practice** with the approved description and existing disclaimer (not an official exam paper).  
2. Prefer new slug such as `/learners-licence` (or `/elite-learners-licence`).  
3. Add **permanent redirects** `/{locale}/k53` ? new path and `/{locale}/practice/k53` ? new path.  
4. **Do not delete** the four questions. Prefer either:  
   - **A (safest):** keep internal track key `"k53"` while public labels/URLs change; or  
   - **B:** `UPDATE practice_questions SET track='learners_licence' WHERE track='k53'` (+ attempts if any) and accept both keys in `practiceAction` during transition.  
5. Leave question IDs (`k53-*`) stable unless a later cleanup is approved � IDs are not user-facing.  
6. `UPDATE commercial_plans` free summary to remove K53 wording.  
7. Update Features, Plans, Tutors, productivity links, smoke scripts, and `commercial.test.ts`.  
8. Refresh docs/audit mentions.  
9. **Do not** import competitor logos, book covers, or proprietary exam banks � keep original RT practice notes.

### 17.6 Repair-wave ticket

| ID | Item | Priority |
| --- | --- | --- |
| RT-F-018 | Replace public K53 branding with Elite Learner's Licence Practice + redirects + copy/DB updates; preserve questions/progress | P1 (brand / founder) |

**Gate:** Awaiting explicit approval before any code or production DB change.

### 17.7 Repair wave status (local � awaiting review before push/deploy)

**RT-F-018 implemented locally (4 Dec 2026):**
- Public route `/[locale]/learners-licence` with Elite Learner's Licence Practice branding + approved description + non-official disclaimer
- Permanent redirects in `next.config.ts`: `/:locale/k53` and `/:locale/practice/k53` ? `/:locale/learners-licence`
- Internal track key remains `k53`; four questions preserved; attempts untouched
- Migration `0022_elite_learners_licence_brand` updates free-plan summary copy
- Features / Plans / Tutors / productivity copy updated; smoke + export scripts updated
- Tests: `tests/learners-licence-brand.test.ts`

**Gate:** Commit for review first. Push + Railway deploy only after founder review of test evidence.
