# Wave 1 blockers (staging / backups)

## Offsite backup directory — BLOCKED

| Field | Value |
| --- | --- |
| Check | `BACKUP_OFFSITE_DIR` environment variable |
| Observed | **UNSET** on the machine that ran Wave 1 restore drill (2026-12-04) |
| Local drill | **PASS** — `scripts/restore-drill.ts` succeeded; see `restore-drill-log.txt` (drill sets a temp offsite dir for the test only) |
| Production offsite | **BLOCKED** until owner configures a durable offsite path |

### Owner action

1. Choose a durable offsite directory on another disk or synced volume (not only `data/backups` on the same volume as live data).
2. Set permanently for backup jobs, e.g. Windows scheduled task / Railway cron / ops host:

```text
BACKUP_OFFSITE_DIR=D:\rt-offsite-backups
```

3. Re-run `npm run backup` (or `tsx scripts/backup.ts`) and confirm copies land under that path.
4. Keep `data/backups` as the local on-box copy (already present under the repo `data/backups/`).

## Staging service readiness — PARTIAL / BLOCKED for E2E

| Field | Value |
| --- | --- |
| Empty Railway env `staging` | **Created** — id `b659510c-7cdd-4d72-8b9b-e140b06984c1` |
| Staging **service instance** | **MISSING** — `serviceInstances.edges: []` (probe 2026-12-04; see `staging-probe-2026-12-04.json`) |
| Staging volumes | **NONE** — `railway volume list --json` → `{ "volumes": [] }` while linked to staging |
| Empty volume + vars + deploy | **Not done** — see `README.md` |
| Owner | Project owner / Railway admin |

**Do not** attach `rustenburg-today-volume` (production) to staging.

### Probe note (Railway CLI 5.75)

`volume list` / `volume add` no longer take `-p/-e/-s`; they use the **linked** environment. Sequence:

```text
railway environment link staging
railway volume list --json
# after a staging service instance exists:
railway volume add -m /data --json
railway environment link production
```

Volume add is **blocked** until a staging service instance exists (env alone is not enough).
