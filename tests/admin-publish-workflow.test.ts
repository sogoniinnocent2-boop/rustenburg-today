/**
 * Admin publishing workflow smoke: assign desk → publish news → public list → revoke denies further publish.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { run } from "../src/server/db";
import { assignDepartment, canPublishSection, revokeDepartment } from "../src/server/departments";
import { listArticles, publishDeskArticle } from "../src/server/editorial";
import { useTestDatabase } from "../src/server/init";
import { grantRole } from "../src/server/permissions";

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

function clearArticleRate(userId: string): void {
  run("DELETE FROM rate_limits WHERE bucket = ?", `article:${userId}`);
}

let admin: SessionUser;
let desk: SessionUser;

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-admin-publish-wf-")));
  admin = person("admin-publish-wf", ["administrator"]);
  desk = person("desk-publish-wf");
});

test("admin assigns news desk, desk publishes, public list shows it, revoke denies further publish", () => {
  assert.equal(canPublishSection(desk, "news"), false);

  assignDepartment(admin, { userId: desk.id, section: "news" });
  desk = loadUser(desk.id)!;
  assert.equal(canPublishSection(desk, "news"), true);
  assert.equal(canPublishSection(desk, "health"), false);

  clearArticleRate(desk.id);
  const published = publishDeskArticle(desk, {
    categorySlug: "local-news",
    language: "en",
    title: "Admin workflow: Tlhabane clinic hours update",
    excerpt: "Assigned news desk publishes one body story for the public list.",
    body: "This smoke test confirms the admin assign → desk publish → public visibility → revoke deny workflow without staging evidence files.",
    imageUrl: "/uploads/admin-publish-workflow.jpg",
  });

  const publicList = listArticles({ locale: "en" });
  assert.equal(
    publicList.items.some((item) => item.slug === published.slug),
    true,
    "published desk article must appear on the public article list",
  );

  revokeDepartment(admin, desk.id, "news");
  desk = loadUser(desk.id)!;
  assert.equal(canPublishSection(desk, "news"), false);

  clearArticleRate(desk.id);
  assert.throws(
    () =>
      publishDeskArticle(desk, {
        categorySlug: "local-news",
        language: "en",
        title: "Should be refused after news desk revoke",
        excerpt: "Revoked desk must not publish further news articles.",
        body: "A fuller body that is long enough for editorial validation before the assignment gate refuses the publish after revoke.",
        imageUrl: "/uploads/admin-publish-workflow-denied.jpg",
      }),
    /not assigned/i,
  );
});
