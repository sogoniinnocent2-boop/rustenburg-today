/**
 * Advertising create → payment_status unpaid (Paystack CTA gate on account page).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { campaignStats, createCampaign, listAdvertiserCampaigns, liveCampaigns, recordAdEvent, reviewCampaign, verifyCampaignPayment } from "../src/server/commerce";
import { get } from "../src/server/db";
import { useTestDatabase } from "../src/server/init";
import { grantRole } from "../src/server/permissions";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const accountPage = path.join(root, "src", "app", "[locale]", "account", "[[...tab]]", "page.tsx");

let advertiser: SessionUser;
let admin: SessionUser;

function account(prefix: string, roles: string[] = []): SessionUser {
  const email = `${prefix}-${Math.random().toString(16).slice(2)}@example.com`;
  const created = registerAccount({
    email,
    password: "password123",
    displayName: prefix,
    dateOfBirth: "1988-08-08",
    acceptedTerms: true,
    guardianConsent: false,
    locale: "en",
    ip: email,
  });
  verifyEmail(created.verifyToken);
  for (const role of roles) grantRole(created.userId, role);
  return loadUser(created.userId)!;
}

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-campaign-unpaid-")));
  advertiser = account("ad-unpaid", ["advertiser"]);
  admin = account("ad-admin", ["administrator"]);
});

test("createCampaign leaves payment_status unpaid and appears on advertiser list", () => {
  const start = new Date().toISOString().slice(0, 10);
  const end = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const id = createCampaign(advertiser, {
    productPlacement: "homepage-banner",
    title: "Unpaid create suite banner",
    destinationUrl: "https://example.com/ads",
    start,
    end,
    budgetRands: "250",
    altText: "Unpaid suite creative",
    mediaUrl: "/brand/banner.svg",
  });

  const row = get<{ payment_status: string; status: string; approval_status: string }>(
    "SELECT payment_status, status, approval_status FROM advertising_campaigns WHERE id = ?",
    id,
  );
  assert.equal(row?.payment_status, "unpaid");
  assert.equal(row?.approval_status, "pending");
  assert.equal(row?.status, "submitted");

  const listed = listAdvertiserCampaigns(advertiser.id);
  const item = listed.find((c) => String(c.id) === id);
  assert.ok(item);
  assert.equal(item?.payment_status, "unpaid");

  reviewCampaign(admin, id, true);
  assert.equal(liveCampaigns("homepage-banner").some((c) => String(c.id) === id), false);
});

test("account advertisements tab wires Paystack CTA for unpaid campaigns", () => {
  assert.equal(fs.existsSync(accountPage), true);
  const source = fs.readFileSync(accountPage, "utf8");
  assert.match(source, /payment === ["']unpaid["']/);
  assert.match(source, /payment === ["']verified["'] \|\| payment === ["']waived["']/);
  assert.match(source, /campaignStats/);
  assert.match(source, /PaystackPayForm/);
  assert.match(source, /referenceType="campaign"/);
});

test("campaignStats counts only viewable impressions and real clicks", () => {
  const start = new Date().toISOString().slice(0, 10);
  const end = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const id = createCampaign(advertiser, {
    productPlacement: "homepage-banner",
    title: "Stats honesty banner",
    destinationUrl: "https://example.com/stats",
    start,
    end,
    budgetRands: "100",
    altText: "Stats creative",
    mediaUrl: "/brand/banner.svg",
  });
  reviewCampaign(admin, id, true);
  verifyCampaignPayment(admin, id, "test-ref-stats");

  assert.deepEqual(campaignStats(id), { impressions: 0, clicks: 0, ctr: 0 });

  const skipped = recordAdEvent(id, "impression", { viewerKey: "viewer-a", viewable: false });
  assert.equal(skipped.recorded, false);
  assert.deepEqual(campaignStats(id), { impressions: 0, clicks: 0, ctr: 0 });

  const impressed = recordAdEvent(id, "impression", { viewerKey: "viewer-a", viewable: true });
  assert.equal(impressed.recorded, true);
  const clicked = recordAdEvent(id, "click", { viewerKey: "viewer-a" });
  assert.equal(clicked.recorded, true);

  const stats = campaignStats(id);
  assert.equal(stats.impressions, 1);
  assert.equal(stats.clicks, 1);
  assert.equal(stats.ctr, 100);
});
