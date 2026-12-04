import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { NextRequest } from "next/server";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import { POST as apiPost } from "../src/app/api/v1/[...path]/route";
import { loadUser, registerAccount, verifyEmail } from "../src/server/auth";
import { analyticsSnapshot } from "../src/server/finance";
import { useTestDatabase } from "../src/server/init";
import { grantRole } from "../src/server/permissions";
import { collectPublicAnalytics } from "../src/server/store";
import { t } from "../src/lib/i18n";

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-ops-seo-")));
});

test("robots disallows private admin/my/account shells (locale-aware)", () => {
  const doc = robots();
  const rule = Array.isArray(doc.rules) ? doc.rules[0] : doc.rules;
  const disallow = rule && "disallow" in rule ? (rule.disallow as string[] | string) : [];
  const list = Array.isArray(disallow) ? disallow : [disallow];
  for (const needle of ["/*/admin", "/*/my", "/*/account", "/api/", "/*/auth/"]) {
    assert.ok(list.includes(needle), `missing ${needle}`);
  }
});

test("sitemap lists public shells only — no auth/admin/my/account", () => {
  const entries = sitemap();
  const urls = entries.map((row) => row.url);
  assert.ok(urls.some((url) => url.includes("/en/news")));
  assert.ok(urls.some((url) => /\/en$/.test(url) || url.endsWith("/en")));
  for (const url of urls) {
    assert.doesNotMatch(url, /\/(admin|my|account|auth|department|desk)(\/|$)/);
  }
});

test("account and auth pages export noindex metadata", () => {
  const account = fs.readFileSync(path.join(process.cwd(), "src/app/[locale]/account/[[...tab]]/page.tsx"), "utf8");
  const auth = fs.readFileSync(path.join(process.cwd(), "src/app/[locale]/auth/[action]/page.tsx"), "utf8");
  assert.match(account, /robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/);
  assert.match(auth, /robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/);
});

test("OAuth provider buttons stay gated on configured() helpers", () => {
  const authPage = fs.readFileSync(path.join(process.cwd(), "src/app/[locale]/auth/[action]/page.tsx"), "utf8");
  assert.match(authPage, /googleConfigured\(\)/);
  assert.match(authPage, /appleConfigured\(\)/);
  assert.match(authPage, /facebookConfigured\(\)/);
  assert.match(authPage, /if\s*\(!google\s*&&\s*!apple\s*&&\s*!facebook\)/);
});

test("email templates carry Rustenburg Today brand without requiring SMTP", () => {
  for (const locale of ["en", "af", "tn"] as const) {
    assert.match(t(locale, "email.verify.subject"), /Rustenburg Today/);
    assert.match(t(locale, "email.verify.body"), /Rustenburg Today/);
    assert.match(t(locale, "email.reset.body"), /\{url\}/);
    assert.match(t(locale, "email.notice.body"), /Rustenburg Today/);
  }
  const mail = fs.readFileSync(path.join(process.cwd(), "src/server/mail.ts"), "utf8");
  assert.match(mail, /if\s*\(!process\.env\.SMTP_HOST\)\s*return\s*\{\s*delivered:\s*0/);
});

test("collectPublicAnalytics records public paths and skips private shells", () => {
  const publicHit = collectPublicAnalytics("page_view", "/en/news", null);
  assert.equal(publicHit.recorded, true);
  const privateHit = collectPublicAnalytics("page_view", "/en/admin", null);
  assert.equal(privateHit.recorded, false);
  assert.throws(() => collectPublicAnalytics("invented_metric", "/en/news", null), /not accepted/);
});

test("POST /api/v1/analytics/collect feeds real aggregates", async () => {
  const email = `ops-analytics-${Math.random().toString(16).slice(2)}@example.invalid`;
  const created = registerAccount({
    email,
    password: "password123",
    displayName: "Ops Analytics",
    dateOfBirth: "1990-01-01",
    acceptedTerms: true,
    guardianConsent: false,
    locale: "en",
    ip: email,
  });
  verifyEmail(created.verifyToken);
  const admin = loadUser(created.userId);
  if (!admin) throw new Error("missing admin");
  grantRole(admin.id, "administrator");
  const adminUser = loadUser(admin.id)!;

  const before = analyticsSnapshot(adminUser).pageViews7Days;
  const req = new NextRequest("http://127.0.0.1:3000/api/v1/analytics/collect", {
    method: "POST",
    headers: {
      origin: "http://127.0.0.1:3000",
      host: "127.0.0.1:3000",
      "content-type": "application/json",
    },
    body: JSON.stringify({ event: "page_view", path: "/en/marketplace?utm=x" }),
  });
  const res = await apiPost(req, { params: Promise.resolve({ path: ["analytics", "collect"] }) });
  assert.equal(res.status, 200);
  const payload = (await res.json()) as { ok: boolean; data: { recorded: boolean; path: string } };
  assert.equal(payload.ok, true);
  assert.equal(payload.data.recorded, true);
  assert.equal(payload.data.path, "/en/marketplace");

  const after = analyticsSnapshot(adminUser);
  assert.equal(after.available, true);
  assert.ok(after.pageViews7Days >= before + 1);
});
