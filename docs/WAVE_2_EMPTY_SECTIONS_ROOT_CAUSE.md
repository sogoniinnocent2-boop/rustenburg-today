# Wave 2 — Empty city sections root-cause (RT-F-004 / RT-F-011)

**Method:** Read-only production SQLite counts (`evidence/functional-audit/prod-content-counts.json`, 3 Dec 2026) + code review of list/query filters.  
**No fake businesses, jobs, events or ads were created.**

## Production counts (summary)

| Dataset | Count | Public filter |
| --- | --- | --- |
| Active users | 4 | — |
| All users (health `users`) | 19 historically | Health counts **all** rows; Wave 2 adds `usersActive` |
| Published non-demo articles | 8 | `status=published`, `is_demo=0` |
| Articles with department_slug | 8 | Desk attribution |
| Businesses | **0** | `status=published` AND `deleted_at IS NULL` |
| Marketplace products | **0** | `listing_status=published` |
| Jobs | **0** | `status=published` |
| Events | **0** | `status=published` |
| Live ad campaigns | **0** | approved + paid/waived + date window |
| Community posts | **0** | `status=published` |
| Podcasts / videos / properties | **0** | respective published filters |
| Desk assignments | 96 | 3 editors × 32 desks |

## Per-vertical verdict

| Vertical | Frontend route works? | Query broken? | Records hidden by filter? | Root cause |
| --- | --- | --- | --- | --- |
| Business directory | Yes (200) | No — `listBusinesses` published-only | No hidden published rows | **CONTENT SHORTAGE** |
| Marketplace | Yes + checkout honesty | No — `listProducts` | No | **CONTENT SHORTAGE** + payments **BLOCKED** |
| Jobs | Yes | No — `listJobs` | No | **CONTENT SHORTAGE** |
| Events | Yes | No — `listEvents` | No | **CONTENT SHORTAGE** |
| Property / food / sports / tourism / health / … city modules | Yes (routes load) | Module lists use published/`deleted_at` patterns in `city.ts` | No evidence of mass false filter | **CONTENT SHORTAGE** |
| Advertising catalogue | Yes | Products seeded in code; campaigns table empty of live rows | N/A | **CONTENT SHORTAGE** + payment **BLOCKED** for go-live |
| Community | Yes | `listPosts` published | No | **CONTENT SHORTAGE** |
| Podcasts / TV / radio stream | Pages load | Media tables empty / radio needs licensed URL | Radio offline by design until stream set | **CONTENT SHORTAGE** / **BLOCKED** config |
| News / Official / desks | Yes | 8 published articles exist | Demo filter working (0 demos) | **PARTIAL CONTENT** — brand still thin (RT-F-011) |

### Code defects found in this investigation?

**No query bug was found that would hide a full catalogue of published businesses/jobs/events.** Empty UIs match empty tables.

### Related non-content issues

- Create buttons on section pages link to `/{section}/new` which correctly require sign-in.
- Paid ads cannot complete without a payment provider (separate from emptiness).

## Content activation plan (for owner approval — do not invent)

### Phase C1 — News credibility (editors)

1. Publish regular **Official Stories** and at least one **Main Editorial** when ready.  
2. Each of the three desk editors publishes one real update on a priority desk (news, events, business, notices).  
3. Keep `is_demo=0` for anything public-facing.

### Phase C2 — Directory bootstrap (business desk / owners)

1. Invite or register verified local businesses with **real** names, phones, and categories.  
2. Admin verifies before feature/promote.  
3. Target: 10–20 published businesses before marketing the directory heavily.

### Phase C3 — Jobs & events

1. Employers/organisers post real vacancies and events with closing/start dates.  
2. Moderators publish only after basic checks (existing admin vacancy evidence fields).

### Phase C4 — Advertising

1. Submit real campaigns only after staging ad workflow passes.  
2. Go live only after Wave 7 payment path — or explicit admin waive policy documented.

### Phase C5 — Media

1. Connect licensed radio stream URL when rights exist.  
2. Publish podcasts/videos only with rights notes.

**Approval gate:** Owner confirms which verticals to activate first and supplies or authorises real copy. Engineering must not fabricate listings.
