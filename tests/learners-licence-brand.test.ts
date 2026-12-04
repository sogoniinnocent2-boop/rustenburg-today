import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { listPlans, markPractice, practiceSet } from "../src/server/commercial";
import { useTestDatabase } from "../src/server/init";
import { all, get } from "../src/server/db";

function account(prefix: string): SessionUser {
  const email = `${prefix}-${Math.random().toString(16).slice(2)}@example.com`;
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
  const user = loadUser(created.userId);
  if (!user) throw new Error("missing user");
  return user;
}

let customer: SessionUser;

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-learners-")));
  customer = account("learners");
});

test("Elite Learner's Licence page uses RT branding and keeps the non-official disclaimer", () => {
  const page = fs.readFileSync(new URL("../src/app/[locale]/learners-licence/page.tsx", import.meta.url), "utf8");
  assert.match(page, /Elite Learner/);
  assert.match(page, /Prepare for your South African learner/);
  assert.match(page, /not an\s+official examination paper/i);
  assert.doesNotMatch(page, /\bK53 practice\b/);
  assert.match(page, /track" value="k53"/);
});

test("public copy surfaces no longer advertise K53 branding", () => {
  const files = [
    "../src/app/[locale]/features/page.tsx",
    "../src/app/[locale]/plans/page.tsx",
    "../src/app/[locale]/tutors/page.tsx",
    "../src/app/[locale]/[section]/page.tsx",
  ];
  for (const file of files) {
    const text = fs.readFileSync(new URL(file, import.meta.url), "utf8");
    assert.doesNotMatch(text, /\bK53 practice\b/);
    assert.doesNotMatch(text, /\bK53 notes\b/);
    assert.match(text, /learners-licence|Elite Learner/);
  }
});

test("permanent redirects are configured for legacy K53 URLs", () => {
  const config = fs.readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");
  assert.match(config, /source:\s*"\/:locale\/k53"/);
  assert.match(config, /source:\s*"\/:locale\/practice\/k53"/);
  assert.match(config, /destination:\s*"\/:locale\/learners-licence"/);
  assert.match(config, /permanent:\s*true/);
});

test("all four learner-licence questions remain on internal track k53", () => {
  const questions = practiceSet("k53");
  assert.equal(questions.length, 4);
  const ids = questions.map((q) => q.id).sort();
  assert.deepEqual(ids, ["k53-red", "k53-side", "k53-stop", "k53-urban"].sort());
  const perfect = markPractice(customer, "k53", [0, 0, 0, 0]);
  assert.equal(perfect.correct, 4);
  assert.equal(perfect.total, 4);
  const attempts = all<{ track: string; correct: number; total: number }>(
    "SELECT track, correct, total FROM practice_attempts WHERE user_id = ? ORDER BY created_at",
    customer.id,
  );
  assert.ok(attempts.length >= 1);
  assert.equal(attempts[0]?.track, "k53");
  assert.equal(attempts[0]?.correct, 4);
});

test("free plan summary uses Elite Learner's Licence Practice and migration is recorded", () => {
  const free = listPlans().find((plan) => plan.code === "free");
  assert.ok(free);
  assert.match(free!.summary, /Elite Learner's Licence Practice/);
  assert.doesNotMatch(free!.summary, /\bK53\b/);
  const migration = get<{ id: string }>("SELECT id FROM schema_migrations WHERE id = ?", "0022_elite_learners_licence_brand");
  assert.equal(migration?.id, "0022_elite_learners_licence_brand");
  const questionCount = get<{ c: number }>("SELECT COUNT(*) AS c FROM practice_questions WHERE track = ?", "k53");
  assert.equal(questionCount?.c, 4);
});
