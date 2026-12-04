/**
 * Isolated restore drill — never writes into production DATA_DIR.
 *
 * Usage:
 *   npx tsx scripts/restore-test.ts [path-to-backup.db]
 *
 * When no path is given, creates a disposable SQLite DB under os.tmpdir(),
 * runs createBackup into a separate offsite temp folder, then restoreBackupIsolated
 * into a third temp folder. Production / Railway DATA_DIR is never touched.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

async function main() {
  const sourceArg = process.argv[2]?.trim();
  const liveData = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data"));

  const isolateRoot = fs.mkdtempSync(path.join(os.tmpdir(), "rt-restore-test-isolate-"));
  if (path.resolve(isolateRoot) === liveData || isolateRoot.startsWith(`${liveData}${path.sep}`)) {
    throw new Error("Refusing to run restore-test inside live DATA_DIR");
  }

  let sourceDb = sourceArg || "";
  let scratchData: string | null = null;

  if (!sourceDb) {
    scratchData = fs.mkdtempSync(path.join(os.tmpdir(), "rt-restore-test-data-"));
    if (path.resolve(scratchData) === liveData) throw new Error("Scratch DATA_DIR collided with live data");
    process.env.DATA_DIR = scratchData;
    process.env.SEED_DEMO = "false";
    const offsite = fs.mkdtempSync(path.join(os.tmpdir(), "rt-restore-test-offsite-"));
    process.env.BACKUP_OFFSITE_DIR = offsite;
    process.env.BACKUP_ALLOW_SAME_VOLUME = "true";

    const { useTestDatabase } = await import("../src/server/init");
    const { createBackup } = await import("../src/server/backup");
    useTestDatabase(scratchData);
    const saved = createBackup({ allowSameVolume: true });
    sourceDb = saved.offsiteDb;
  }

  if (path.resolve(sourceDb) === path.join(liveData, "rustenburg.db")) {
    throw new Error("Refusing to treat the live production database as a restore-test source");
  }

  const { restoreBackupIsolated } = await import("../src/server/backup");
  const result = restoreBackupIsolated(sourceDb, isolateRoot);
  console.log(
    JSON.stringify({
      ok: result.ok,
      integrity: result.integrity,
      users: result.users,
      articles: result.articles,
      restoredDb: path.basename(result.restoredDb),
      isolateRoot: path.basename(isolateRoot),
      source: path.basename(sourceDb),
      touchedLiveDataDir: false,
      liveDataDir: "(redacted — not used)",
    }),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "restore-test failed");
  process.exit(1);
});
