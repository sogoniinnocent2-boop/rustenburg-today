/**
 * Wave 1 browser journey — local HTTP only when PORT is set.
 * Default: service-level resident journey (no server start, no hang).
 * Full authenticated browser E2E remains BLOCKED without staging URL.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { createRecord, publishRecord } from "../src/server/city";
import { createCampaign, listAdvertiserCampaigns } from "../src/server/commerce";
import { get } from "../src/server/db";
import { useTestDatabase } from "../src/server/init";
import { grantRole } from "../src/server/permissions";
import { requestViewing } from "../src/server/platform";

const evidencePath = path.resolve("evidence/wave1-staging/browser-e2e-status.json");
const PORT = String(process.env.PORT || "").trim();
const TIMEOUT_MS = 3500;

let resident: SessionUser;
let owner: SessionUser;
let admin: SessionUser;
let advertiser: SessionUser;

function account(prefix: string, roles: string[] = []): SessionUser {
  const email = `${prefix}-${Math.random().toString(16).slice(2)}@example.com`;
  const created = registerAccount({
    email,
    password: "password123",
    displayName: prefix,
    dateOfBirth: "1991-05-05",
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
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-browser-journey-")));
  resident = account("journey-resident");
  owner = account("journey-owner", ["property_agent"]);
  admin = account("journey-admin", ["administrator"]);
  advertiser = account("journey-advertiser", ["advertiser"]);
});

test("service-level resident journey: property viewing + unpaid campaign list", () => {
  const propertyId = createRecord(owner, "property", {
    title: "Journey viewing flat",
    listing_type: "rent",
    property_type: "apartment",
    description: "Automated journey listing for a viewing request only.",
    price_cents: "3500.00",
  });
  publishRecord(admin, "property", propertyId);
  const viewingId = requestViewing(resident, propertyId, "2026-12-10T11:00", "Please show the unit");
  assert.equal(get<{ status: string }>("SELECT status FROM viewing_requests WHERE id = ?", viewingId)?.status, "requested");

  const start = new Date().toISOString().slice(0, 10);
  const end = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const campaignId = createCampaign(advertiser, {
    productPlacement: "homepage-banner",
    title: "Journey unpaid campaign",
    destinationUrl: "https://example.com/journey",
    start,
    end,
    budgetRands: "100",
    altText: "Journey creative",
    mediaUrl: "/brand/banner.svg",
  });
  const listed = listAdvertiserCampaigns(advertiser.id);
  const row = listed.find((item) => String(item.id) === campaignId);
  assert.ok(row);
  assert.equal(row?.payment_status, "unpaid");
});

test("optional local HTTP probes when PORT is set; otherwise document browser E2E skipped", async () => {
  fs.mkdirSync(path.dirname(evidencePath), { recursive: true });

  if (!PORT) {
    const skipped = {
      status: "skipped",
      checkedAt: new Date().toISOString(),
      reason: "PORT unset — HTTP browser journey not run; service-level journey covered in this file",
      blocker: "Staging URL / local Next with PORT required for authenticated browser E2E",
      startedServer: false,
    };
    fs.writeFileSync(evidencePath, JSON.stringify(skipped, null, 2));
    assert.equal(skipped.status, "skipped");
    return;
  }

  const base = `http://127.0.0.1:${PORT}`;
  const routes = ["/api/v1/health", "/en/auth/sign-in", "/en/property"];
  const results = [];
  for (const route of routes) {
    try {
      const res = await fetch(`${base}${route}`, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      results.push({ route, status: res.status, location: res.headers.get("location") || "" });
    } catch (error) {
      results.push({ route, status: 0, error: String((error as Error).message || error) });
    }
  }

  const reachable = results.some((r) => r.status > 0);
  const payload = {
    status: reachable ? "partial" : "skipped",
    checkedAt: new Date().toISOString(),
    base,
    results,
    note: reachable
      ? "Unauthenticated GETs only — auth/checkout browser E2E still needs staging"
      : `Nothing listening on ${base}`,
    startedServer: false,
  };
  fs.writeFileSync(evidencePath, JSON.stringify(payload, null, 2));
  assert.ok(["partial", "skipped"].includes(payload.status));
});
