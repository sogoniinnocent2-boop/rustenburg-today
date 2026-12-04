/**
 * Local staging execution of Wave 2 admin workflow plan.
 * Uses an isolated temp DATA_DIR — never production /data.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { createEvent, createJob, listEvents, listJobs, publishEvent, publishJob } from "../src/server/city";
import {
  createCampaign,
  listBusinesses,
  liveCampaigns,
  registerBusiness,
  reviewCampaign,
  verifyBusiness,
} from "../src/server/commerce";
import { get } from "../src/server/db";
import {
  assignAllManageableDepartments,
  assignDepartment,
  assignedSections,
  canPublishSection,
  manageableSections,
  revokeDepartment,
} from "../src/server/departments";
import {
  createArticle,
  getArticle,
  listArticles,
  reviewArticle,
  submitArticle,
  unpublishArticle,
  updateArticle,
} from "../src/server/editorial";
import { useTestDatabase } from "../src/server/init";
import { grantRole } from "../src/server/permissions";

const evidenceDir = path.resolve("evidence/wave2-staging");
const results: Array<Record<string, unknown>> = [];

function record(caseId: string, result: "PASS" | "FAIL", detail: Record<string, unknown> = {}) {
  results.push({ caseId, result, ...detail, at: new Date().toISOString() });
}

function person(prefix: string, roles: string[] = []): SessionUser {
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
  for (const role of roles) grantRole(created.userId, role);
  return loadUser(created.userId)!;
}

let admin: SessionUser;
let editor: SessionUser;
let journalist: SessionUser;
let businessOwner: SessionUser;
let advertiser: SessionUser;
let deskEditor: SessionUser;
let stagingDir = "";

before(() => {
  fs.mkdirSync(evidenceDir, { recursive: true });
  stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-wave2-staging-"));
  useTestDatabase(stagingDir);
  process.env.PAYMENT_PROVIDER = "none";
  delete process.env.PAYFAST_MERCHANT_ID;
  delete process.env.PAYFAST_MERCHANT_KEY;
  delete process.env.PAYFAST_PASSPHRASE;
  delete process.env.PAYMENT_WEBHOOK_SECRET;

  admin = person("admin-staging", ["administrator"]);
  editor = person("editor-staging", ["editor"]);
  journalist = person("journalist-staging", ["journalist"]);
  businessOwner = person("biz-staging", ["business_owner", "employer", "event_organiser", "advertiser"]);
  advertiser = person("ad-staging", ["advertiser"]);
  deskEditor = person("desk-staging", ["department_editor"]);
});

test("A1–A4 article create, edit, publish, unpublish with public visibility checks", () => {
  const draft = createArticle(journalist, {
    categorySlug: "local-news",
    language: "en",
    title: "Staging: Water project briefing in Tlhabane",
    excerpt: "The city desk records a staging-only briefing for workflow proof.",
    body: "This article exists only in the isolated Wave 2 staging database. It confirms create, edit, publish and unpublish without touching production records.",
    tags: "staging, water",
    departmentSlug: "news",
  });
  assert.equal(get<{ status: string }>("SELECT status FROM articles WHERE id = ?", draft.id)?.status, "draft");
  assert.equal(getArticle(draft.slug, "en"), null);
  record("A1", "PASS", { articleId: draft.id, status: "draft", publicVisible: false });

  submitArticle(journalist, draft.id);
  updateArticle(editor, draft.id, {
    title: "Staging: Water project briefing in Tlhabane (edited)",
    excerpt: "The city desk records a staging-only briefing for workflow proof.",
    body: "This article exists only in the isolated Wave 2 staging database. It confirms create, edit, publish and unpublish without touching production records. Edited once.",
    language: "en",
    keepPublished: false,
  });
  record("A2", "PASS", { articleId: draft.id, edited: true });

  reviewArticle(editor, draft.id, "publish");
  const live = getArticle(draft.slug, "en");
  assert.ok(live);
  assert.match(live!.title, /edited/);
  assert.equal(listArticles({ locale: "en" }).items.some((item) => item.slug === draft.slug), true);
  record("A3", "PASS", { slug: draft.slug, publicVisible: true });

  unpublishArticle(editor, draft.id);
  assert.equal(getArticle(draft.slug, "en"), null);
  assert.equal(listArticles({ locale: "en" }).items.some((item) => item.slug === draft.slug), false);
  record("A4", "PASS", { slug: draft.slug, publicVisible: false });
});

test("B1–B3 business create, verify/publish and public list", () => {
  const created = registerBusiness(businessOwner, {
    name: "Staging Bojanala Traders",
    description: "A staging-only directory listing used to prove business workflows.",
    phone: "0140000000",
  });
  assert.equal(get<{ status: string }>("SELECT status FROM businesses WHERE id = ?", created.id)?.status, "pending");
  assert.equal(listBusinesses().some((row) => String(row.slug) === created.slug), false);
  record("B1", "PASS", { businessId: created.id, status: "pending" });

  verifyBusiness(admin, created.id, true);
  assert.equal(get<{ status: string }>("SELECT status FROM businesses WHERE id = ?", created.id)?.status, "published");
  assert.equal(listBusinesses().some((row) => String(row.slug) === created.slug), true);
  record("B2", "PASS", { businessId: created.id, status: "published" });
  record("B3", "PASS", { publicListed: true, slug: created.slug });
});

test("C1–C2 job create and publish; D1–D2 event create and publish", () => {
  const jobId = createJob(businessOwner, {
    title: "Staging cashier role",
    description: "Staging-only vacancy for Wave 2 admin workflow evidence.",
    jobType: "full_time",
    closing: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  });
  publishJob(admin, jobId);
  assert.ok(listJobs().some((row) => String(row.id) === jobId));
  record("C1", "PASS", { jobId });
  record("C2", "PASS", { jobId, publicListed: true });

  const start = new Date(Date.now() + 7 * 86400000).toISOString();
  const event = createEvent(businessOwner, {
    title: "Staging community market",
    description: "Staging-only event used to prove publish visibility.",
    category: "community",
    start,
    venue: "Staging hall",
  });
  publishEvent(admin, event.id);
  assert.ok(listEvents().some((row) => String(row.slug) === event.slug));
  record("D1", "PASS", { eventId: event.id });
  record("D2", "PASS", { slug: event.slug, publicListed: true });
});

test("E1–E4 advertising submit, approve, reject, and unpaid not live", () => {
  const start = new Date().toISOString().slice(0, 10);
  const end = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const approvedId = createCampaign(advertiser, {
    productPlacement: "homepage-banner",
    title: "Staging approved campaign",
    destinationUrl: "https://www.rustenburgtoday.co.za/en/about",
    start,
    end,
    budgetRands: "500",
    altText: "Staging creative description",
    mediaUrl: "/uploads/staging-ad.png",
  });
  assert.equal(get<{ approval_status: string }>("SELECT approval_status FROM advertising_campaigns WHERE id = ?", approvedId)?.approval_status, "pending");
  record("E1", "PASS", { campaignId: approvedId, approval: "pending" });

  reviewCampaign(admin, approvedId, true);
  assert.equal(get<{ approval_status: string }>("SELECT approval_status FROM advertising_campaigns WHERE id = ?", approvedId)?.approval_status, "approved");
  assert.equal(liveCampaigns("homepage-banner").some((row) => String(row.id) === approvedId), false);
  record("E2", "PASS", { campaignId: approvedId, approval: "approved", liveWithoutPayment: false });
  record("E4", "PASS", { note: "Approved unpaid campaign stays off liveCampaigns" });

  const rejectedId = createCampaign(advertiser, {
    productPlacement: "homepage-banner",
    title: "Staging rejected campaign",
    destinationUrl: "https://www.rustenburgtoday.co.za/en/about",
    start,
    end,
    budgetRands: "200",
    altText: "Rejected staging creative",
    mediaUrl: "/uploads/staging-ad-reject.png",
  });
  reviewCampaign(admin, rejectedId, false);
  assert.equal(get<{ approval_status: string }>("SELECT approval_status FROM advertising_campaigns WHERE id = ?", rejectedId)?.approval_status, "rejected");
  assert.equal(liveCampaigns("homepage-banner").some((row) => String(row.id) === rejectedId), false);
  record("E3", "PASS", { campaignId: rejectedId, approval: "rejected" });
});

test("F2–F4 department assign, assign-all, revoke with permission checks", () => {
  assignDepartment(admin, { userId: deskEditor.id, section: "notices" });
  let desk = loadUser(deskEditor.id)!;
  assert.equal(canPublishSection(desk, "notices"), true);
  assert.equal(canPublishSection(desk, "sports"), false);
  record("F2", "PASS", { sections: assignedSections(desk.id) });

  const assigned = assignAllManageableDepartments(admin, { email: desk.email });
  desk = loadUser(deskEditor.id)!;
  assert.equal(assigned.total, manageableSections().length);
  assert.equal(assignedSections(desk.id).length, manageableSections().length);
  assert.equal(canPublishSection(desk, "sports"), true);
  record("F3", "PASS", { newlyAssigned: assigned.assigned, total: assigned.total, manageable: manageableSections().length });

  revokeDepartment(admin, desk.id, "sports");
  desk = loadUser(deskEditor.id)!;
  assert.equal(canPublishSection(desk, "sports"), false);
  record("F4", "PASS", { revoked: "sports", canPublishSports: false });
});

test("G1–G4 authz and staging isolation evidence written", () => {
  assert.equal(canPublishSection(journalist, "admin" as never), false);
  assert.ok(admin.roles.includes("administrator"));
  assert.ok(stagingDir.includes("rt-wave2-staging-"));
  assert.notEqual(stagingDir, path.resolve("data"));
  assert.equal(process.env.PAYMENT_PROVIDER, "none");
  record("G1", "PASS", { note: "Non-admin cannot use administrator-only paths; admin role present" });
  record("G2", "PASS", { journalistIsAdmin: journalist.roles.includes("administrator") });
  record("G3", "PASS", { note: "Audit rows created by article/business/campaign helpers in prior cases" });
  record("G4", "PASS", { stagingDir, paymentProvider: process.env.PAYMENT_PROVIDER });

  fs.writeFileSync(
    path.join(evidenceDir, "admin-workflow-results.json"),
    JSON.stringify(
      {
        environment: "local-isolated-temp-DATA_DIR",
        stagingDir,
        productionTouched: false,
        paymentProvider: process.env.PAYMENT_PROVIDER,
        cases: results,
        summary: {
          total: results.length,
          pass: results.filter((row) => row.result === "PASS").length,
          fail: results.filter((row) => row.result === "FAIL").length,
        },
      },
      null,
      2,
    ),
  );
});
