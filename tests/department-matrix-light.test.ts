import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { NEWS_PUBLISHING_DEPARTMENTS } from "../src/lib/news-display";
import { loadUser, type SessionUser } from "../src/server/auth";
import { get, run } from "../src/server/db";
import { createArticle, listDepartmentStories, reviewArticle, submitArticle } from "../src/server/editorial";
import { useTestDatabase } from "../src/server/init";
import { listOfficialStories } from "../src/server/newsedition";
import { grantRole } from "../src/server/permissions";

/** Five diverse desks — lighter than the full news-display matrix. */
const LIGHT_DESKS = [
  { slug: "news", label: "News and Journalism" },
  { slug: "events", label: "Events" },
  { slug: "business", label: "Business and Economy" },
  { slug: "jobs", label: "Jobs and Opportunities" },
  { slug: "notices", label: "Public Notices" },
] as const;

function editor(): SessionUser {
  const id = get<{ id: string }>("SELECT id FROM users LIMIT 1")!.id;
  grantRole(id, "administrator");
  grantRole(id, "editor");
  grantRole(id, "journalist");
  const user = loadUser(id);
  assert.ok(user);
  return user!;
}

function clearArticleRate(userId: string): void {
  run("DELETE FROM rate_limits WHERE bucket = ?", `article:${userId}`);
}

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-dept-matrix-light-")));
});

test("light matrix: five diverse desks publish body news publicly", () => {
  for (const desk of LIGHT_DESKS) {
    assert.ok(
      NEWS_PUBLISHING_DEPARTMENTS.some((item) => item.slug === desk.slug),
      `${desk.slug} must remain a publishing department`,
    );
  }

  const user = editor();
  const published: Array<{ id: string; slug: string; desk: string }> = [];

  for (const desk of LIGHT_DESKS) {
    clearArticleRate(user.id);
    const created = createArticle(user, {
      title: `${desk.label} light matrix update for Rustenburg`,
      excerpt: `A ${desk.label} body item for the light publish matrix.`,
      body: `Rustenburg Today ${desk.label} desk published this light-matrix body story for public department and official feed checks.`,
      categorySlug: "local-news",
      language: "en",
      departmentSlug: desk.slug,
      displayType: "body",
      priority: "standard",
    });
    submitArticle(user, created.id);
    reviewArticle(user, created.id, "publish");
    const dept = listDepartmentStories(desk.slug, "en", 20, { displayType: "body" });
    assert.ok(
      dept.some((item) => item.slug === created.slug),
      `${desk.slug} body missing from department feed`,
    );
    published.push({ id: created.id, slug: created.slug, desk: desk.slug });
  }

  assert.equal(published.length, 5);
  const official = listOfficialStories({ displayType: "body", limit: 40 });
  for (const row of published) {
    assert.ok(
      official.items.some((item) => item.key === `article:${row.id}` || item.href.endsWith(`/${row.slug}`)),
      `${row.desk} story missing from public official stories`,
    );
  }
});
