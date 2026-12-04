import path from "node:path";
import { createBackup } from "../src/server/backup";
import { readS3BackupConfig, uploadBackupArtifactsToS3 } from "../src/server/backup-s3";

async function main() {
  try {
    const result = createBackup();
    const s3 = readS3BackupConfig();
    if (!s3) {
      console.log(JSON.stringify({ ...result, objectStore: "skipped — BACKUP_S3_* unset" }));
      return;
    }
    const localUploads = result.localDb.replace(/\.db$/, "-uploads");
    const localManifest = path.join(path.dirname(result.localDb), path.basename(result.localDb, ".db") + "-manifest.json");
    const uploaded = await uploadBackupArtifactsToS3(result.localDb, localUploads, localManifest);
    console.log(JSON.stringify({ ...result, objectStore: uploaded }));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Backup failed");
    process.exit(1);
  }
}

void main();
