/**
 * Lightweight permission matrix across every manageable department desk.
 * Permission checks only (plus one cheap news publish) — must stay well under 60s.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { run } from "../src/server/db";
import {
  assignDepartment,
  canPublishSection,
  manageableSections,
  revokeDepartment,
} from "../src/server/departments";
import { listArticles, publishDeskArticle } from "../src/server/editorial";
import { useTestDatabase } from "../src/server/init";
import { grantRole } from "../src/server/permissions";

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

function clearArticleRate(userId: string): void {
  run("DELETE FROM rate_limits WHERE bucket = ?", `article:${userId}`);
}

let admin: SessionUser;
let desks: string[];

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-dept-matrix-32-")));
  admin = account("matrix32-admin");
  grantRole(admin.id, "administrator");
  admin = loadUser(admin.id)!;
  desks = manageableSections();
});

test("manageableSections exposes exactly 32 desks", () => {
  assert.equal(desks.length, 32, `expected 32 manageable desks, got ${desks.length}: ${desks.join(",")}`);
});

test("each of 32 desks: assign-only grants canPublishSection; other restricted desk stays false", () => {
  assert.ok(desks.length >= 2);
  const other = desks.find((slug) => slug !== "news") || desks[1]!;

  for (const section of desks) {
    const user = account(`desk-${section}`);
    assignDepartment(admin, { userId: user.id, section });
    const desk = loadUser(user.id)!;
    assert.equal(canPublishSection(desk, section), true, `${section} must allow assigned desk`);
    const restrictedOther = section === other ? desks.find((slug) => slug !== section)! : other;
    assert.equal(
      canPublishSection(desk, restrictedOther),
      false,
      `${section} desk must not publish ${restrictedOther}`,
    );
    revokeDepartment(admin, user.id, section);
    const cleared = loadUser(user.id)!;
    assert.equal(canPublishSection(cleared, section), false, `${section} must deny after revoke`);
  }
});

test("assigned news desk can publish one public article; health-only cannot", () => {
  const newsUser = account("matrix32-news");
  const healthUser = account("matrix32-health");
  assignDepartment(admin, { userId: newsUser.id, section: "news" });
  assignDepartment(admin, { userId: healthUser.id, section: "health" });
  const newsDesk = loadUser(newsUser.id)!;
  const healthDesk = loadUser(healthUser.id)!;

  clearArticleRate(newsDesk.id);
  const published = publishDeskArticle(newsDesk, {
    categorySlug: "local-news",
    language: "en",
    title: "Matrix 32 news desk publishes one public article",
    excerpt: "Lightweight matrix smoke publish for the news desk only.",
    body: "Rustenburg Today department matrix thirty-two verifies that an assigned news desk can publish one article that appears on the public list.",
    imageUrl: "/uploads/matrix32-news.jpg",
  });
  assert.equal(listArticles({ locale: "en" }).items.some((item) => item.slug === published.slug), true);

  assert.throws(
    () =>
      publishDeskArticle(healthDesk, {
        categorySlug: "local-news",
        language: "en",
        title: "Health desk must not publish news without news assignment",
        excerpt: "This publish must be refused by department assignment checks.",
        body: "A fuller body that is long enough for the editorial validation rules to accept the copy before the assignment gate refuses it.",
        imageUrl: "/uploads/matrix32-health.jpg",
      }),
    /not assigned/i,
  );
});
