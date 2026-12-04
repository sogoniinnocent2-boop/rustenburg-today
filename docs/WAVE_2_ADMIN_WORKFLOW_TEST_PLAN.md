# Wave 2 — Admin workflow verification plan

**Status:** Plan prepared. **Not executed against production.**  
**Prerequisite:** Local staging (`DATA_DIR=./data-staging`) or approved Railway staging (see `WAVE_2_STAGING_PROPOSAL.md`).

Do not mark any workflow **FULLY VERIFIED** until the steps below pass on staging and public pages reflect the change.

## Accounts required

| Role | Purpose |
| --- | --- |
| Administrator | CMS, departments, campaign approve/reject, user tools |
| Department editor | Desk publish on assigned section |
| Business-capable user | Business / job / event / ad create (grant roles on staging only) |
| Anonymous visitor | Confirm public visibility / invisibility |

## Evidence to capture per case

- Timestamp, staging base URL, account role (no passwords).
- Screenshot or HTML snippet of admin before/after.
- Public URL after publish.
- DB row id (staging only) or article slug.
- `npm test` still green.

## Test cases

### A. Articles (CMS / desk)

| ID | Steps | Pass criteria |
| --- | --- | --- |
| A1 Create draft | Admin CMS → create article → save draft | Draft not on `/en/news` public list |
| A2 Edit draft | Change headline/body → save | Draft shows new text in CMS |
| A3 Publish | Publish original non-demo article | Appears on public news/official as designed |
| A4 Unpublish | Unpublish / withdraw | Removed from public lists; correction path if applicable |
| A5 Desk story | Department editor → desk → Story update publish | Section page shows story; attributed to editor |

### B. Business

| ID | Steps | Pass criteria |
| --- | --- | --- |
| B1 Create | Signed-in business role → `/business/new` | Record created; pending or published per rules |
| B2 Edit | Update name/description | Public profile reflects change when published |
| B3 Visibility | Anonymous opens `/business` and slug | Only published rows visible |

### C. Jobs

| ID | Steps | Pass criteria |
| --- | --- | --- |
| C1 Create | `/jobs/new` with closing date | Saved per moderation rules |
| C2 Edit | Change title/closing date | Public detail updates when published |
| C3 Expiry | Closing date passed | Listing drops from open list (existing product rule) |

### D. Events

| ID | Steps | Pass criteria |
| --- | --- | --- |
| D1 Create | `/events/new` | Saved per rules |
| D2 Edit | Change title/time | Public page updates when published |
| D3 List | `/events` | Only published events |

### E. Advertising

| ID | Steps | Pass criteria |
| --- | --- | --- |
| E1 Submit | Advertiser → `/advertising/new` creative | Campaign `pending` / unpaid |
| E2 Approve | Admin approve | Approval status approved; still not live without payment/waive |
| E3 Reject | Admin reject | Rejected; not on homepage sponsored slot |
| E4 Live gate | Without payment provider | Campaign does **not** appear as paid live ad |

### F. Users & departments

| ID | Steps | Pass criteria |
| --- | --- | --- |
| F1 Role request / grant | Staging-only role change | Permission matches `access.ts` |
| F2 Assign desk | Admin → Departments assign | Editor sees desk in `/department` |
| F3 Assign all | Assign all desks | Coverage count matches manageable sections |
| F4 Revoke | Revoke one desk | Desk disappears for that user; 404/forbidden on deep link |

### G. Cross-checks

| ID | Steps | Pass criteria |
| --- | --- | --- |
| G1 Authz | Anonymous hits `/admin` | Redirect sign-in |
| G2 Authz | Non-admin signed-in hits admin write | Denied |
| G3 Audit | After publish/approve | `audit_logs` row exists (staging DB) |
| G4 Regression | `npm test` | All pass |

## Explicit non-goals until Wave 7

- Paystack / live payment marking campaigns paid via provider.
- Production mutation of live journalism or real businesses.

## Reporting template (per run)

```
Case: A3 Publish
Environment: local staging
Result: PASS|FAIL
Public URL: …
Evidence path: evidence/staging-admin/…
Notes: …
```
