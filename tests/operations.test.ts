import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { backupAlertPath, backupPlatformStatus, createBackup, latestBackupStatus, restoreBackupIsolated } from "../src/server/backup";
import { useTestDatabase } from "../src/server/init";
import { requestAi } from "../src/server/ai";
import { get } from "../src/server/db";
import { paymentProviderStatus } from "../src/server/payments";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-backup-"));
const priorPaymentProvider = process.env.PAYMENT_PROVIDER;

before(() => {
  useTestDatabase(dir);
  delete process.env.BACKUP_OFFSITE_DIR;
  delete process.env.AI_PROVIDER;
  delete process.env.AI_API_KEY;
  delete process.env.PAYMENT_PROVIDER;
});

after(() => {
  if (priorPaymentProvider === undefined) delete process.env.PAYMENT_PROVIDER;
  else process.env.PAYMENT_PROVIDER = priorPaymentProvider;
});

test("a backup without a different disk is a failure", () => {
  assert.throws(() => createBackup(), /BACKUP_OFFSITE_DIR is not set/);
  assert.match(fs.readFileSync(backupAlertPath(), "utf8"), /not set/);
  const sameDisk = fs.mkdtempSync(path.join(os.tmpdir(), "rt-same-disk-"));
  process.env.BACKUP_OFFSITE_DIR = sameDisk;
  assert.throws(() => createBackup(), /same disk/);
  assert.equal(latestBackupStatus().ok, false);
});

test("a verified off-site copy is the only successful backup", () => {
  const offsite = fs.mkdtempSync(path.join(os.tmpdir(), "rt-offsite-"));
  process.env.BACKUP_OFFSITE_DIR = offsite;
  const saved = createBackup({ allowSameVolume: true });
  assert.equal(saved.ok, true);
  assert.equal(saved.integrity, "ok");
  assert.equal(fs.existsSync(saved.offsiteDb), true);
  assert.equal(fs.existsSync(backupAlertPath()), false);
  for (let index = 0; index < 8; index += 1) createBackup({ allowSameVolume: true });
  const local = fs.readdirSync(path.join(dir, "backups")).filter((name) => name.endsWith(".db"));
  const remote = fs.readdirSync(offsite).filter((name) => name.endsWith(".db"));
  assert.equal(local.length, 7);
  assert.equal(remote.length, 9);
  assert.equal(latestBackupStatus().ok, true);
  const platform = backupPlatformStatus();
  assert.equal(platform.offsiteDirConfigured, true);
  assert.equal(platform.s3Configured, false);
  assert.equal(platform.latest.ok, true);
  assert.equal(platform.latest.hasOffsiteArtifact, true);
  assert.equal("offsiteDb" in platform.latest, false);
  const raw = JSON.stringify(platform);
  assert.equal(raw.includes(saved.offsiteDb), false);
  assert.equal(raw.includes(process.env.BACKUP_S3_SECRET_KEY || "___never___"), false);
  const isolate = fs.mkdtempSync(path.join(os.tmpdir(), "rt-restore-isolate-"));
  const restored = restoreBackupIsolated(saved.offsiteDb, isolate);
  assert.equal(restored.ok, true);
  assert.equal(restored.integrity, "ok");
  assert.ok(restored.users >= 0);
  assert.throws(() => restoreBackupIsolated(saved.offsiteDb, dir), /outside the live data directory/);
  assert.throws(() => restoreBackupIsolated(path.join(dir, "rustenburg.db"), isolate), /live database/);
});

test("the assistant stays off and does not store the request text", () => {
  const secret = "private-document-should-not-be-logged";
  assert.throws(() => requestAi("user-1", secret), /No AI provider is configured/);
  const row = get<{ metadata: string }>("SELECT metadata FROM audit_logs WHERE action = 'ai.request' ORDER BY created_at DESC LIMIT 1");
  assert.equal(row?.metadata.includes(secret), false);
  assert.match(row?.metadata || "", /unconfigured/);
  process.env.AI_PROVIDER = "test";
  process.env.AI_API_KEY = "test-key";
  assert.throws(() => requestAi("user-1", "hello"), /live model test/);
  assert.equal(paymentProviderStatus().enabled, false);
});
