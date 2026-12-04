import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { decideRoleRequest, loadUser, registerAccount, requestPrivilegedRole, verifyEmail, type SessionUser } from "../src/server/auth";
import { addToCart, checkoutCart, createProduct, listCart, moderateProduct } from "../src/server/commerce";
import { activePlan, cancelPlan, hasEntitlement, listOpenQuotes, listPlans, resolveSubscriptionAmount, subscribe } from "../src/server/commercial";
import { createPost, listPosts } from "../src/server/community";
import { get, run } from "../src/server/db";
import {
  anonymizeLearnerName,
  attemptChallenge,
  codingChallengeSet,
  gradeCodingChallenge,
  gradeTypingChallenge,
  listCareerPaths,
  listChallenges,
  listEducationCertificates,
  recordEducationGameScore,
  typingPrompt,
} from "../src/server/education";
import { useTestDatabase } from "../src/server/init";
import { grantRole } from "../src/server/permissions";

function account(prefix: string, year = "1990-01-01", guardian = false): SessionUser {
  const email = `${prefix}-${Math.random().toString(16).slice(2)}@example.com`;
  const created = registerAccount({
    email,
    password: "password123",
    displayName: prefix,
    dateOfBirth: year,
    acceptedTerms: true,
    guardianConsent: guardian,
    locale: "en",
    ip: email,
  });
  verifyEmail(created.verifyToken);
  const user = loadUser(created.userId);
  if (!user) throw new Error("missing user");
  return user;
}

let seller: SessionUser;
let buyer: SessionUser;
let learner: SessionUser;
let admin: SessionUser;

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-wave1-")));
  seller = account("seller");
  buyer = account("buyer");
  learner = account("learner", "2011-05-01", true);
  admin = account("admin");
  grantRole(admin.id, "administrator");
  admin = loadUser(admin.id)!;
  requestPrivilegedRole(seller, "seller");
  const request = get<{ id: string }>("SELECT id FROM role_requests WHERE user_id = ? AND role_name = 'seller' AND status = 'pending'", seller.id);
  decideRoleRequest(admin, request!.id, true);
  seller = loadUser(seller.id)!;
  grantRole(buyer.id, "buyer");
  buyer = loadUser(buyer.id)!;
});

test("personal free plan activates without payment", () => {
  const personal = listPlans("personal");
  assert.ok(personal.some((plan) => plan.code === "personal_free"));
  assert.ok(listPlans("school").some((plan) => plan.code === "school_public"));
  assert.ok(listPlans("business").some((plan) => plan.code === "starter" && plan.price_cents === 9900));
  const result = subscribe(learner, "personal_free");
  assert.equal(result.status, "active");
  assert.equal(result.amountCents, 0);
  assert.equal(activePlan(learner.id)?.code, "personal_free");
  assert.equal(hasEntitlement(learner.id, "advanced_alerts"), false);
});

test("annual billing uses annual_price_cents or monthly times ten", () => {
  const starter = listPlans("business").find((plan) => plan.code === "starter");
  assert.ok(starter);
  assert.equal(resolveSubscriptionAmount(starter, "monthly"), 9900);
  // Seeded starter has no annual_price_cents; annual defaults to monthly*10.
  assert.equal(starter.annual_price_cents, null);
  assert.equal(resolveSubscriptionAmount(starter, "annual"), 99000);
  const annual = subscribe(buyer, "starter", "annual");
  assert.equal(annual.amountCents, 99000);
  assert.equal(annual.billingInterval, "annual");
  assert.equal(annual.status, "preview");
  const row = get<{ billing_interval: string; amount_cents: number }>(
    "SELECT billing_interval, amount_cents FROM business_subscriptions WHERE id = ?",
    annual.id,
  );
  assert.equal(row?.billing_interval, "annual");
  assert.equal(row?.amount_cents, 99000);
  cancelPlan(buyer);
  const personalPlus = listPlans("personal").find((plan) => plan.code === "personal_plus");
  assert.ok(personalPlus);
  assert.equal(personalPlus.annual_price_cents, 29000);
  const billedAnnual = subscribe(buyer, "personal_plus", "annual");
  assert.equal(billedAnnual.amountCents, 29000);
  cancelPlan(buyer);
});

test("cancel removes quote entitlements", () => {
  const starter = subscribe(seller, "starter");
  assert.equal(starter.status, "preview");
  assert.equal(hasEntitlement(seller.id, "quotes"), true);
  assert.equal(listOpenQuotes(seller).length >= 0, true);
  cancelPlan(seller);
  assert.equal(hasEntitlement(seller.id, "quotes"), false);
  assert.equal(activePlan(seller.id), null);
  assert.throws(() => listOpenQuotes(seller), /Starter|quote/i);
});

test("community list and create stay free without a paid plan", () => {
  assert.equal(hasEntitlement(buyer.id, "quotes"), false);
  const before = listPosts(buyer.id).total;
  const post = createPost(buyer, { body: "A free community note from the subscriptions suite about the Saturday market." });
  assert.ok(post.id);
  assert.equal(post.status, "published");
  assert.equal(listPosts(buyer.id).total >= before + 1, true);
});

test("cart add and checkout creates an unpaid marketplace order", () => {
  const product = createProduct(seller, {
    title: "Cart lamp",
    description: "A test listing used only for the cart suite.",
    priceRands: "25.00",
    condition: "new",
  });
  moderateProduct(admin, product.id, "publish");
  assert.equal(listCart(buyer.id).length, 0);
  addToCart(buyer, product.id, 2);
  assert.equal(listCart(buyer.id).length, 1);
  const order = checkoutCart(buyer, "collection", "Wave1 cart test");
  assert.equal(order.paymentStatus, "unpaid");
  assert.ok(order.id);
  const row = get<{ payment_status: string; total_cents: number; order_status: string }>(
    "SELECT payment_status, total_cents, order_status FROM marketplace_orders WHERE id = ?",
    order.id,
  );
  assert.equal(row?.payment_status, "unpaid");
  assert.equal(row?.order_status, "placed");
  assert.equal(row?.total_cents, 5000);
  assert.equal(listCart(buyer.id).length, 0);
  assert.throws(() => checkoutCart(buyer, "collection"), /empty/i);
});

test("education challenge attempt grades correctly", () => {
  const challenges = listChallenges();
  assert.equal(challenges.length >= 3, true);
  const math = challenges.find((row) => String(row.id) === "challenge-math-add");
  assert.ok(math);
  const wrong = attemptChallenge(buyer, "challenge-math-add", "41");
  assert.equal(wrong.correct, false);
  assert.equal(wrong.certificateCode, undefined);
  assert.equal(get("SELECT id FROM education_certificates WHERE user_id = ? AND challenge_id = ?", buyer.id, "challenge-math-add"), undefined);
  const right = attemptChallenge(buyer, "challenge-math-add", "42");
  assert.equal(right.correct, true);
  assert.ok(right.certificateCode?.startsWith("RT-EDU-"));
  const certRow = get<{ code: string }>(
    "SELECT code FROM education_certificates WHERE user_id = ? AND challenge_id = ?",
    buyer.id,
    "challenge-math-add",
  );
  assert.equal(certRow?.code, right.certificateCode);
  const again = attemptChallenge(buyer, "challenge-math-add", "42");
  assert.equal(again.certificateCode, right.certificateCode);
  const geo = attemptChallenge(buyer, "challenge-geo-nw", "North West");
  assert.equal(geo.correct, true);
  assert.ok(geo.certificateCode?.startsWith("RT-EDU-"));
  const listed = listEducationCertificates(buyer.id);
  assert.ok(listed.length >= 2);
  assert.ok(listed.every((row) => row.code.startsWith("RT-EDU-")));
});

test("education certificate list anonymizes minor display names", () => {
  run("UPDATE users SET is_minor = 1 WHERE id = ?", buyer.id);
  run("UPDATE profiles SET display_name = ? WHERE user_id = ?", "Minor Learner Name", buyer.id);
  const listed = listEducationCertificates(buyer.id);
  assert.ok(listed.length >= 1);
  assert.ok(listed.every((row) => row.display_name === "Learner"));
  run("UPDATE users SET is_minor = 0 WHERE id = ?", buyer.id);
});

test("education game score records and minor names anonymize", () => {
  const id = recordEducationGameScore(buyer, "math_battle", 40, { correct: 4, total: 5 });
  assert.ok(id);
  const row = get<{ score: number; game: string }>("SELECT score, game FROM education_game_scores WHERE id = ?", id);
  assert.equal(row?.score, 40);
  assert.equal(row?.game, "math_battle");
  assert.equal(anonymizeLearnerName("Thabo", true), "Learner");
  assert.equal(anonymizeLearnerName("Thabo", false), "Thabo");
});

test("typing challenge grades accuracy and records game=typing", () => {
  const prompt = typingPrompt();
  const perfect = gradeTypingChallenge(prompt, 30);
  assert.equal(perfect.accuracyPct, 100);
  assert.equal(perfect.correct, prompt.length);
  assert.ok(perfect.score >= 1000);
  assert.ok(perfect.wpm > 0);
  const mistyped = gradeTypingChallenge("xxx");
  assert.ok(mistyped.accuracyPct < 100);
  const id = recordEducationGameScore(buyer, "typing", perfect.score, {
    accuracyPct: perfect.accuracyPct,
    wpm: perfect.wpm,
  });
  assert.equal(get<{ game: string; score: number }>("SELECT game, score FROM education_game_scores WHERE id = ?", id)?.game, "typing");
});

test("coding challenge seeds three questions and grades on the server", () => {
  const set = codingChallengeSet();
  assert.equal(set.length, 3);
  assert.ok(set.every((row) => row.options.length >= 2 && row.prompt.length > 10));
  const perfect = gradeCodingChallenge([0, 0, 0]);
  assert.equal(perfect.correct, 3);
  assert.equal(perfect.total, 3);
  assert.equal(perfect.score, 30);
  const partial = gradeCodingChallenge([0, 1, 0]);
  assert.equal(partial.correct, 2);
  assert.equal(partial.score, 20);
  assert.throws(() => gradeCodingChallenge([0, 0]), /every coding question/i);
  const id = recordEducationGameScore(buyer, "coding", perfect.score, {
    correct: perfect.correct,
    total: perfect.total,
  });
  assert.equal(get<{ game: string; score: number }>("SELECT game, score FROM education_game_scores WHERE id = ?", id)?.game, "coding");
  assert.equal(get<{ score: number }>("SELECT score FROM education_game_scores WHERE id = ?", id)?.score, 30);
});

test("career explorer returns curated original paths without bursary inventing", () => {
  const careers = listCareerPaths();
  assert.ok(careers.length >= 5);
  const slugs = careers.map((row) => row.slug);
  assert.ok(slugs.includes("artisan"));
  assert.ok(slugs.includes("nursing"));
  assert.ok(slugs.includes("teaching"));
  assert.ok(slugs.includes("mining-safety"));
  assert.ok(slugs.includes("entrepreneurship"));
  assert.ok(careers.every((row) => row.title && row.summary && row.nextSteps));
  assert.ok(careers.every((row) => !/R\s*\d[\d\s,]+\s*(million|bn)?/i.test(row.summary + row.nextSteps)));
});
