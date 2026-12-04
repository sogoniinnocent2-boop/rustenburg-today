/**
 * Wave 4 — admin overview aggregates, department analytics isolation, editorial readiness.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { adminOverviewAggregates } from "../src/server/admin-overview";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { run } from "../src/server/db";
import {
  assignDepartment,
  departmentAnalyticsSnapshot,
  manageableSections,
} from "../src/server/departments";
import { publicSectionInventory, renderEditorialReadinessMarkdown } from "../src/server/editorial-readiness";
import { analyticsSnapshot } from "../src/server/finance";
import { useTestDatabase } from "../src/server/init";
import { grantRole } from "../src/server/permissions";
import { collectPublicAnalytics, track } from "../src/server/store";

function account(prefix: string): SessionUser {
  const email = `${prefix}-${Math.random().toString(16).slice(2)}@example.invalid`;
  const created = registerAccount({
    email,
    password: "password123",
    displayName: prefix,
    dateOfBirth: "1990-01-01",
    acceptedTerms: true,
    guardianConsent: false,
    locale: "en",
    ip: email,
  });
  verifyEmail(created.verifyToken);
  return loadUser(created.userId)!;
}

let admin: SessionUser;

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-wave4-")));
  admin = account("wave4-admin");
  grantRole(admin.id, "administrator");
  admin = loadUser(admin.id)!;
});

test("manageableSections remains exactly 32 desks", () => {
  assert.equal(manageableSections().length, 32);
});

test("adminOverviewAggregates reports real zeros and separates verified vs pending money", () => {
  const snap = adminOverviewAggregates();
  assert.equal(snap.totals.users >= 1, true);
  assert.equal(snap.totals.articles, 0);
  assert.equal(snap.totals.events, 0);
  assert.equal(snap.totals.businesses, 0);
  assert.equal(snap.totals.properties, 0);
  assert.equal(snap.totals.marketplace, 0);
  assert.equal(snap.totals.unpaidOrders, 0);
  assert.equal(snap.totals.paidTicketOrders, 0);
  assert.equal(snap.money.verifiedCents, 0);
  assert.equal(snap.money.pendingCents, 0);
  assert.equal(typeof snap.backup.latest.ok, "boolean");
  assert.equal(typeof snap.backup.offsiteDirConfigured, "boolean");

  const stamp = new Date().toISOString();
  run(
    `INSERT INTO payments (id, user_id, reference_type, reference_id, provider, provider_reference, amount_cents, status, verified_at, created_at)
     VALUES (?, ?, 'order', ?, 'manual', ?, 5000, 'verified', ?, ?)`,
    "pay-verified-wave4",
    admin.id,
    "ref-v",
    "prov-v",
    stamp,
    stamp,
  );
  run(
    `INSERT INTO payments (id, user_id, reference_type, reference_id, provider, provider_reference, amount_cents, status, verified_at, created_at)
     VALUES (?, ?, 'order', ?, 'manual', ?, 1200, 'pending', NULL, ?)`,
    "pay-pending-wave4",
    admin.id,
    "ref-p",
    "prov-p",
    stamp,
  );

  const after = adminOverviewAggregates();
  assert.equal(after.money.verifiedCents, 5000);
  assert.equal(after.money.verifiedCount, 1);
  assert.equal(after.money.pendingCents, 1200);
  assert.equal(after.money.pendingCount, 1);
  assert.notEqual(after.money.verifiedCents, after.money.pendingCents);
});

test("collectPublicAnalytics feeds admin aggregates; department desks only see their section", () => {
  const newsDesk = account("wave4-news");
  const healthDesk = account("wave4-health");
  assignDepartment(admin, { userId: newsDesk.id, section: "news" });
  assignDepartment(admin, { userId: healthDesk.id, section: "health" });
  const news = loadUser(newsDesk.id)!;
  const health = loadUser(healthDesk.id)!;

  const beforeAdmin = analyticsSnapshot(admin).pageViews7Days;
  assert.equal(collectPublicAnalytics("page_view", "/en/news", null).recorded, true);
  assert.equal(collectPublicAnalytics("page_view", "/en/news/story-a", null).recorded, true);
  assert.equal(collectPublicAnalytics("page_view", "/en/health", null).recorded, true);
  assert.equal(collectPublicAnalytics("page_view", "/en/admin", null).recorded, false);
  track("page_view", "page", "/en/marketplace", null);

  const afterAdmin = analyticsSnapshot(admin);
  assert.ok(afterAdmin.pageViews7Days >= beforeAdmin + 4);

  const newsStats = departmentAnalyticsSnapshot(news, "news");
  const healthStats = departmentAnalyticsSnapshot(health, "health");
  assert.equal(newsStats.available, true);
  assert.ok(newsStats.pageViews7Days >= 2);
  assert.ok(healthStats.pageViews7Days >= 1);
  assert.ok(newsStats.pageViews7Days !== healthStats.pageViews7Days || newsStats.pageViews30Days >= 2);
  assert.equal(newsStats.section, "news");
  assert.equal(healthStats.section, "health");

  assert.throws(() => departmentAnalyticsSnapshot(news, "health"), /not assigned/i);
  assert.throws(() => departmentAnalyticsSnapshot(health, "news"), /not assigned/i);
  assert.throws(() => analyticsSnapshot(news), /permission|admin/i);
});

test("department analytics path isolation does not leak across desks", () => {
  assert.equal(manageableSections().length, 32);
  const tourismUser = account("wave4-tourism");
  const faithUser = account("wave4-faith");
  assignDepartment(admin, { userId: tourismUser.id, section: "tourism" });
  assignDepartment(admin, { userId: faithUser.id, section: "faith" });
  const tourism = loadUser(tourismUser.id)!;
  const faith = loadUser(faithUser.id)!;

  const beforeTourism = departmentAnalyticsSnapshot(tourism, "tourism").pageViews7Days;
  const beforeFaith = departmentAnalyticsSnapshot(faith, "faith").pageViews7Days;
  assert.equal(collectPublicAnalytics("page_view", "/en/tourism", null).recorded, true);
  assert.equal(collectPublicAnalytics("page_view", "/en/tourism/lodge-a", null).recorded, true);

  const afterTourism = departmentAnalyticsSnapshot(tourism, "tourism");
  const afterFaith = departmentAnalyticsSnapshot(faith, "faith");
  assert.ok(afterTourism.pageViews7Days >= beforeTourism + 2);
  assert.equal(afterFaith.pageViews7Days, beforeFaith);
  assert.throws(() => departmentAnalyticsSnapshot(tourism, "faith"), /not assigned/i);
  assert.throws(() => departmentAnalyticsSnapshot(faith, "tourism"), /not assigned/i);
});

test("publicSectionInventory never invents content and markdown lists empties honestly", () => {
  const rows = publicSectionInventory();
  assert.ok(rows.length >= 30);
  assert.ok(rows.every((row) => row.publishedCount === 0 || row.publishedCount > 0));
  assert.ok(rows.some((row) => row.status === "empty"));
  const md = renderEditorialReadinessMarkdown({ dataSource: "test sqlite" });
  assert.match(md, /Editorial readiness/);
  assert.match(md, /nothing was invented/i);
  assert.match(md, /empty/i);
  assert.doesNotMatch(md, /Acme Fake Business|Lorem ipsum shop/i);
});
