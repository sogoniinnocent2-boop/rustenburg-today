import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { decideRoleRequest, loadUser, registerAccount, requestPrivilegedRole, verifyEmail, type SessionUser } from "../src/server/auth";
import { addToCart, checkoutCart, createProduct, listCart, moderateProduct } from "../src/server/commerce";
import { activePlan, hasEntitlement, listPlans, subscribe } from "../src/server/commercial";
import { get } from "../src/server/db";
import { anonymizeLearnerName, attemptChallenge, listChallenges, recordEducationGameScore } from "../src/server/education";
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
  const right = attemptChallenge(buyer, "challenge-math-add", "42");
  assert.equal(right.correct, true);
  const geo = attemptChallenge(buyer, "challenge-geo-nw", "North West");
  assert.equal(geo.correct, true);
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
