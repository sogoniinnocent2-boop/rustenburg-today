# Durable offsite backups (S3 / Cloudflare R2)

Same-volume restore drills prove copy/restore logic. They are **not** independent disaster recovery.

## Required variables (never commit)

```text
BACKUP_S3_ENDPOINT=https://<accountid>.r2.cloudflarestorage.com   # omit for AWS
BACKUP_S3_REGION=auto                                            # or us-east-1
BACKUP_S3_BUCKET=rustenburg-today-backups
BACKUP_S3_ACCESS_KEY=…
BACKUP_S3_SECRET_KEY=…
BACKUP_S3_PREFIX=rustenburg-backups/
```

Also keep a directory offsite for the local runner:

```text
BACKUP_OFFSITE_DIR=C:\rt-offsite-backups
BACKUP_ALLOW_SAME_VOLUME=true   # only when no second disk exists
```

## Run

```bash
npm run backup
```

Uploads `*.db`, `*-manifest.json`, and `*-uploads/**` when `BACKUP_S3_*` is complete.

## Staging / Railway

Hobby single-volume hosts should run backups from an ops machine or cron worker with `BACKUP_S3_*` set — not only from `/data` on the same volume.
