import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import {
  listOpenBusinessClaims,
  openClaimForBusiness,
  registerBusiness,
  reviewBusinessClaim,
  submitBusinessClaim,
  verifyBusiness,
} from "../src/server/commerce";
import { createEvent, createJob, publishEvent, publishJob } from "../src/server/city";
import { get } from "../src/server/db";
import { useTestDatabase } from "../src/server/init";
import { grantRole } from "../src/server/permissions";
import { centreItemsForUser, listMySubmissions, mapLifecycle, SUBMISSION_CENTRE } from "../src/server/submissions";
import { platformReadiness } from "../src/server/editorial-readiness";

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-submissions-")));
});

function person(tag: string, roles: string[] = []): SessionUser {
  const email = `${tag}-${Math.random().toString(16).slice(2)}@example.test`;
  const created = registerAccount({
    email,
    password: "password123",
    displayName: tag,
    dateOfBirth: "1990-01-01",
    acceptedTerms: true,
    guardianConsent: false,
    locale: "en",
    ip: email,
  });
  verifyEmail(created.verifyToken);
  const user = loadUser(created.userId);
  if (!user) throw new Error("missing user");
  for (const role of roles) grantRole(user.id, role);
  return loadUser(user.id)!;
}

test("submission centre lists content-specific entry points", () => {
  assert.ok(SUBMISSION_CENTRE.length >= 12);
  assert.ok(SUBMISSION_CENTRE.some((item) => item.href === "/news/new"));
  assert.ok(SUBMISSION_CENTRE.some((item) => item.href === "/business/new"));
  assert.ok(SUBMISSION_CENTRE.some((item) => item.href === "/events/new"));
});

test("mapLifecycle normalises stored statuses without trusting the browser", () => {
  assert.equal(mapLifecycle("article", "draft"), "DRAFT");
  assert.equal(mapLifecycle("article", "in_review"), "UNDER_REVIEW");
  assert.equal(mapLifecycle("business", "pending"), "SUBMITTED");
  assert.equal(mapLifecycle("business", "published", { verification: "verified" }), "PUBLISHED");
  assert.equal(mapLifecycle("product", "expired"), "ARCHIVED");
  assert.equal(mapLifecycle("claim", "rejected"), "REJECTED");
});

test("contributor tracks submissions after create and publish workflows", () => {
  const employer = person("employer-track", ["employer", "event_organiser"]);
  const admin = person("admin-track", ["administrator"]);

  const jobId = createJob(employer, {
    title: "Warehouse assistant",
    description: "A genuine test vacancy used only by the automated suite.",
    jobType: "full-time",
    jobKind: "job",
    closing: "2099-12-31",
  });
  const event = createEvent(employer, {
    title: "Community market day",
    description: "A test community market used only by the automated suite.",
    category: "community",
    start: "2099-06-01T10:00:00.000Z",
    venue: "Civic Centre",
  });

  let mine = listMySubmissions(employer.id);
  assert.ok(mine.some((row) => row.id === jobId && row.lifecycle === "SUBMITTED"));
  assert.ok(mine.some((row) => row.id === event.id && row.lifecycle === "SUBMITTED"));

  publishJob(admin, jobId);
  publishEvent(admin, event.id);

  mine = listMySubmissions(employer.id);
  assert.ok(mine.some((row) => row.id === jobId && row.lifecycle === "PUBLISHED"));
  assert.ok(mine.some((row) => row.id === event.id && row.lifecycle === "PUBLISHED"));

  const ready = platformReadiness();
  assert.equal(typeof ready.pendingSubmissions.total, "number");
});

test("business claim requires evidence, blocks duplicates, and transfers ownership only on approval", () => {
  const owner = person("biz-owner-claim", ["business_owner"]);
  const claimant = person("biz-claimant", []);
  const rival = person("biz-rival", []);
  const admin = person("biz-admin-claim", ["administrator"]);

  const business = registerBusiness(owner, {
    name: "Claimable Bakery",
    description: "A test bakery listing used only by the automated suite.",
    categorySlug: "retail",
  });
  verifyBusiness(admin, business.id, true);

  assert.throws(() => submitBusinessClaim(claimant, business.id, { evidence: "too short" }), /authorised|20 characters/i);

  const claimId = submitBusinessClaim(claimant, business.id, {
    evidence: "I hold the company registration and lease for Claimable Bakery in Rustenburg.",
    contactPhone: "0140000000",
  });
  assert.ok(openClaimForBusiness(business.id, claimant.id));
  assert.equal(listOpenBusinessClaims().length, 1);

  assert.throws(
    () =>
      submitBusinessClaim(rival, business.id, {
        evidence: "I also want this bakery listing and have paperwork ready for review.",
      }),
    /already under review/i,
  );

  assert.throws(() => reviewBusinessClaim(admin, claimId, false), /reason/i);
  reviewBusinessClaim(admin, claimId, false, "Evidence did not prove authority.");
  assert.equal(listOpenBusinessClaims().length, 0);

  const retry = submitBusinessClaim(claimant, business.id, {
    evidence: "Company registration CIPCS number and municipal lease attached for Claimable Bakery.",
  });
  reviewBusinessClaim(admin, retry, true, "Documents verified.");

  const row = get<{ owner_id: string; verification_status: string }>("SELECT owner_id, verification_status FROM businesses WHERE id = ?", business.id);
  assert.equal(row?.owner_id, claimant.id);
  assert.equal(row?.verification_status, "verified");

  const tracked = listMySubmissions(claimant.id);
  assert.ok(tracked.some((item) => item.kind === "claim" && item.lifecycle === "APPROVED"));
  assert.ok(tracked.some((item) => item.kind === "business" && item.id === business.id));
});

test("centre items respect permissions without inventing access", () => {
  const resident = person("centre-resident", []);
  const items = centreItemsForUser(resident.id);
  const community = items.find((item) => item.key === "community");
  const business = items.find((item) => item.key === "business");
  assert.equal(community?.allowed, true);
  assert.equal(business?.allowed, false);
});
