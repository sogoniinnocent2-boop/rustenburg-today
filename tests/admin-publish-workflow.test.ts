/**
 * Admin publishing workflow smoke: assign desk → publish news → public list → revoke denies further publish.
 * Also covers organiser event submit (pending) → admin approve (publish) → public list.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { get, run } from "../src/server/db";
import { createEvent, listEvents, publishEvent } from "../src/server/city";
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
let organiser: SessionUser;

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-admin-publish-wf-")));
  admin = person("admin-publish-wf", ["administrator"]);
  desk = person("desk-publish-wf");
  organiser = person("event-organiser-wf", ["event_organiser"]);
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

test("organiser submits event as pending; admin approve publishes to public list", () => {
  const start = new Date(Date.now() + 7 * 86400000).toISOString();
  const created = createEvent(organiser, {
    title: "Wave1 approval: community clean-up",
    description: "Organiser submit stays pending until an events manager or admin publishes it.",
    category: "community",
    start,
    venue: "Tlhabane park",
  });

  const pending = get<{ status: string; organiser_id: string }>("SELECT status, organiser_id FROM events WHERE id = ?", created.id);
  assert.equal(pending?.status, "pending");
  assert.equal(pending?.organiser_id, organiser.id);
  assert.equal(
    listEvents().some((row) => String(row.slug) === created.slug),
    false,
    "pending events must not appear on the public list",
  );

  publishEvent(admin, created.id);

  const published = get<{ status: string }>("SELECT status FROM events WHERE id = ?", created.id);
  assert.equal(published?.status, "published");
  assert.equal(
    listEvents().some((row) => String(row.slug) === created.slug),
    true,
    "approved event must appear on the public list",
  );
});
