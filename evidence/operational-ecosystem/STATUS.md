# Operational ecosystem — evidence (submission centre + business claims)

Generated: 2026-12-04T18:09:03.2046179+02:00
Tests: 189/189 pass (was 184; +5 submissions-claims)
Typecheck: pass

## Shipped

- Migration `0011_business_claims` (additive)
- `src/server/submissions.ts` — lifecycle map + `listMySubmissions` + centre catalogue + pending counts
- Public routes: `/submit`, `/my/submissions`
- Business claim form on published business pages
- Admin queue: Business claims (approve/reject with reason)
- Admin readiness: pending submission breakdown + claim counts
- Contributor redirects after submit → `/my/submissions`

## Owner blockers (unchanged)

Paystack, OAuth, BACKUP_OFFSITE/S3, real content, real staff assignments, commercial prices.
See `OWNER_LAUNCH_HANDOVER.md`.
