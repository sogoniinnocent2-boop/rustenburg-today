# Readiness status — tip `705d781` (not production-deployed)

Checked: 2026-12-04 · Evidence in this folder · Guide: `FINAL_OWNER_CONFIGURATION_GUIDE.md` · Checklist: `OWNER_SECURE_CHECKLIST.md`

| Area | Code complete | Owner configuration complete | Sandbox verified | Production verified | Launch-ready |
| --- | --- | --- | --- | --- | --- |
| Paystack | **Yes** (tests + implementation) | **No** — production still `PAYMENT_PROVIDER=none`; staging missing secret + webhook secret | **No** — no genuine charge without secrets | **No** | **No** |
| Google OAuth | **Yes** | **No** — vars unset | **No** | **No** — buttons correctly hidden | **No** |
| Apple OAuth | **Yes** | **No** — vars unset | **No** | **No** — buttons correctly hidden | **No** |
| Facebook OAuth | **Yes** | **No** — vars unset | **No** | **No** — buttons correctly hidden | **No** |
| Offsite backups | **Yes** | **Partial** — staging has offsite path; production Railway has no `BACKUP_*`; S3 unset | **Yes (ops drill)** — createBackup + isolated restore, `touchedLiveDataDir:false` (`ops-backup-restore.json`) | **No** — no production offsite/S3 proof | **No** |
| Editorial | **Yes** (CMS + planner) | **No** — real staff/content not assigned/published this pass | **N/A** (content, not sandbox) | **Partial** — submit centre 200; no invented news published | **No** |

## Deployment recommendation (no deploy performed)

1. You complete Railway + console checkboxes in `OWNER_SECURE_CHECKLIST.md` (Test Mode Paystack first; OAuth providers you want at launch; ops `BACKUP_*` / S3).
2. Prefer proving sandbox charge on **staging** once `PAYSTACK_SECRET_KEY` + `PAYSTACK_WEBHOOK_SECRET` are set there.
3. Then **explicitly authorise** deploy of `705d781` (or newer) to production Railway.
4. After deploy: recheck `provider-status`, one Test Mode charge, OAuth sign-ins for configured providers, production backup runner restore-test.
5. Only after sandbox green + your written approval: switch to live Paystack keys (`PAYMENT_MODE=live`). Keep Transfer off.

**Do not** treat code-complete as launch-ready.
