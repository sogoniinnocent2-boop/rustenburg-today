import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { createRecord } from "../src/server/city";
import { registerBusiness } from "../src/server/commerce";
import { activePlan, cancelPlan, expireDueSubscriptions, familySlotLimit, featureDeal, hasEntitlement, listExpiringSubscriptions, listOpenQuotes, markPractice, remindExpiringSubscriptions, requestOpenQuote, respondToQuote, revenueLines, setPlanPrice, setPropertyFeatured, subscribe } from "../src/server/commercial";
import { get, run } from "../src/server/db";
import { AppError } from "../src/server/errors";
import { createDocument, solveSudoku, solveWord, dailyLetters } from "../src/server/studio";
import { pendingHistoryNotes, submitHistoryNote } from "../src/server/heritage";
import { acceptInvite, createHousehold, householdSlotUsage, inviteAdult, mySafety } from "../src/server/safetrack";
import { putSetting } from "../src/server/store";
import { useTestDatabase } from "../src/server/init";
import { applyPaymentWebhook } from "../src/server/payments";
import { grantRole } from "../src/server/permissions";

function account(prefix: string, year = "1990-01-01", guardian = false): SessionUser {
  const email = `${prefix}-${Math.random().toString(16).slice(2)}@example.com`;
  const created = registerAccount({ email, password: "password123", displayName: prefix, dateOfBirth: year, acceptedTerms: true, guardianConsent: guardian, locale: "en", ip: email });
  verifyEmail(created.verifyToken);
  const user = loadUser(created.userId);
  if (!user) throw new Error("missing user");
  return user;
}

function pay(id: string, cents: number, eventId: string): void {
  const body = JSON.stringify({ event_id: eventId, type: "payment.succeeded", reference_type: "subscription", reference_id: id, amount_cents: cents, currency: "ZAR" });
  const signature = createHmac("sha256", "test-secret").update(body).digest("hex");
  assert.equal(applyPaymentWebhook(body, signature).status, "processed");
  assert.equal(applyPaymentWebhook(body, signature).status, "duplicate");
}

let owner: SessionUser;
let customer: SessionUser;
let admin: SessionUser;

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-commerce-")));
  process.env.PAYMENT_WEBHOOK_SECRET = "test-secret";
  owner = account("owner");
  customer = account("customer");
  admin = account("desk");
  grantRole(owner.id, "business_owner");
  grantRole(admin.id, "administrator");
  owner = loadUser(owner.id)!;
  admin = loadUser(admin.id)!;
});

test("plans stay unpaid until a signed webhook, and free tools do not invent scores", () => {
  const teen = account("teen", "2012-04-02", true);
  assert.throws(() => subscribe(teen, "starter"), /under 18/);
  const free = subscribe(owner, "free");
  assert.equal(free.status, "active");
  assert.equal(free.amountCents, 0);
  assert.throws(() => listOpenQuotes(owner), /Starter/);
  assert.throws(() => subscribe(owner, "starter"), /Cancel/);
  cancelPlan(owner);
  const starter = subscribe(owner, "starter");
  assert.equal(starter.status, "preview");
  assert.equal(starter.amountCents, 9900);
  assert.equal(activePlan(owner.id)?.code, "starter");
  const quote = requestOpenQuote(customer, "plumbing", "I need a plumber for a leaking tap this week");
  const business = registerBusiness(owner, { name: "Tap Desk", description: "A test plumbing business for the suite." });
  respondToQuote(owner, quote, business.id, "Call-out is R450, parts extra.");
  assert.equal(listOpenQuotes(owner).length, 1);
  const document = createDocument(owner, { businessId: business.id, kind: "quotation", clientName: "Lebo", lines: [{ description: "Call-out", quantity: 2, unitCents: 45000 }] });
  assert.equal(document.totalCents, 90000);
  assert.throws(() => featureDeal(owner, "missing"), /Growth/);
  cancelPlan(owner);
  const growth = subscribe(owner, "growth");
  assert.equal(growth.status, "preview");
  const deal = createRecord(owner, "deal", { title: "Tap special", description: "A test offer for the suite only.", deal_type: "daily", price: "50.00" });
  featureDeal(owner, deal);
  assert.equal(revenueLines().some((line) => line.reference_type === "subscription"), false);
  putSetting("payment_mode", "enabled");
  cancelPlan(owner);
  const billed = subscribe(owner, "starter");
  assert.equal(billed.status, "unpaid");
  const wrong = JSON.stringify({ event_id: "sub-wrong", type: "payment.succeeded", reference_type: "subscription", reference_id: billed.id, amount_cents: 100, currency: "ZAR" });
  assert.throws(() => applyPaymentWebhook(wrong, createHmac("sha256", "test-secret").update(wrong).digest("hex")), /does not match/);
  pay(billed.id, 9900, "sub-starter");
  assert.throws(() => subscribe(owner, "enterprise"), /closed/);
  assert.throws(() => setPlanPrice(customer, "enterprise", 50000), /permission/);
  setPlanPrice(admin, "enterprise", 50000);
  assert.equal(markPractice(customer, "k53", [0, 0, 0, 0]).correct, 4);
  assert.equal(markPractice(customer, "k53", [-1, -1, -1, -1]).correct, 0);
  assert.equal(markPractice(customer, "trivia", [0, 0, 0, 0]).correct, 4);
  const puzzle = dailyLetters();
  assert.equal(solveWord(customer, puzzle.token, "not-the-word"), false);
  assert.equal(solveSudoku(customer, [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1]), true);
  assert.equal(revenueLines().find((line) => line.reference_type === "subscription")?.cents, 9900);
});

test("a history note stays unpublished until review", () => {
  assert.throws(() => submitHistoryNote(customer, { kind: "correction", body: "The siege date needs a source note in the margin.", source: "Family copy of a church minute", consent: false }), /Consent/);
  submitHistoryNote(customer, { kind: "correction", body: "The siege date needs a source note in the margin.", source: "Family copy of a church minute", consent: true });
  assert.equal(pendingHistoryNotes().length, 1);
});

test("property featured listings need ownership and growth entitlement", () => {
  putSetting("payment_mode", "disabled");
  if (activePlan(owner.id)) cancelPlan(owner);
  grantRole(owner.id, "landlord");
  owner = loadUser(owner.id)!;
  const listing = createRecord(owner, "property", {
    title: "Featured house",
    description: "A test property listing for the featured suite only.",
    listing_type: "sale",
    property_type: "house",
    price: "850000.00",
  });
  assert.throws(() => setPropertyFeatured(owner, listing, true), /Growth|feature_property|admin/i);
  assert.throws(() => setPropertyFeatured(customer, listing, true), /owner/i);
  const growth = subscribe(owner, "growth");
  assert.equal(growth.status, "preview");
  assert.equal(hasEntitlement(owner.id, "feature_property"), true);
  setPropertyFeatured(owner, listing, true);
  assert.equal(get<{ featured: number }>("SELECT featured FROM properties WHERE id = ?", listing)?.featured, 1);
  setPropertyFeatured(owner, listing, false);
  assert.equal(get<{ featured: number }>("SELECT featured FROM properties WHERE id = ?", listing)?.featured, 0);
  cancelPlan(owner);
});

test("sandbox subscription fulfilment sets period_end from billing_interval", () => {
  if (activePlan(owner.id)) cancelPlan(owner);
  putSetting("payment_mode", "sandbox");
  const monthly = subscribe(owner, "starter", "monthly");
  assert.equal(monthly.status, "unpaid");
  assert.equal(monthly.billingInterval, "monthly");
  pay(monthly.id, 9900, "sub-period-monthly");
  const monthlyRow = get<{ status: string; period_end: string | null; paid_at: string | null }>(
    "SELECT status, period_end, paid_at FROM business_subscriptions WHERE id = ?",
    monthly.id,
  );
  assert.equal(monthlyRow?.status, "active");
  assert.ok(monthlyRow?.period_end);
  assert.ok(monthlyRow?.paid_at);
  const monthlyEnd = Date.parse(monthlyRow!.period_end!);
  const paidAt = Date.parse(monthlyRow!.paid_at!);
  assert.ok(Number.isFinite(monthlyEnd) && Number.isFinite(paidAt));
  const monthlyDays = (monthlyEnd - paidAt) / (24 * 60 * 60 * 1000);
  assert.ok(monthlyDays >= 29.5 && monthlyDays <= 30.5);

  cancelPlan(owner);
  const annual = subscribe(owner, "starter", "annual");
  assert.equal(annual.status, "unpaid");
  pay(annual.id, 99000, "sub-period-annual");
  const annualRow = get<{ status: string; period_end: string | null; paid_at: string | null }>(
    "SELECT status, period_end, paid_at FROM business_subscriptions WHERE id = ?",
    annual.id,
  );
  assert.equal(annualRow?.status, "active");
  assert.ok(annualRow?.period_end);
  const annualDays = (Date.parse(annualRow!.period_end!) - Date.parse(annualRow!.paid_at!)) / (24 * 60 * 60 * 1000);
  assert.ok(annualDays >= 364.5 && annualDays <= 365.5);
  cancelPlan(owner);
  putSetting("payment_mode", "disabled");
});

test("expireDueSubscriptions marks past period_end as expired and listExpiringSubscriptions scopes upcoming", () => {
  if (activePlan(owner.id)) cancelPlan(owner);
  putSetting("payment_mode", "sandbox");
  const billed = subscribe(owner, "starter", "monthly");
  pay(billed.id, 9900, "sub-expire-due");
  const soon = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
  run("UPDATE business_subscriptions SET period_end = ? WHERE id = ?", soon, billed.id);
  assert.equal(listExpiringSubscriptions(7).some((row) => row.id === billed.id), true);
  assert.equal(listExpiringSubscriptions(1).some((row) => row.id === billed.id), false);

  const past = new Date(Date.now() - 60_000).toISOString();
  run("UPDATE business_subscriptions SET period_end = ? WHERE id = ?", past, billed.id);
  assert.equal(expireDueSubscriptions(), 1);
  assert.equal(get<{ status: string }>("SELECT status FROM business_subscriptions WHERE id = ?", billed.id)?.status, "expired");
  assert.equal(activePlan(owner.id), null);
  assert.equal(
    get<{ c: number }>(
      "SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND notification_type = 'subscription' AND title = 'Subscription expired'",
      owner.id,
    )?.c ?? 0,
    1,
  );
  assert.equal(expireDueSubscriptions(), 0);
  putSetting("payment_mode", "disabled");
});

test("remindExpiringSubscriptions notifies once within 7 days via renewal_notified_at", () => {
  if (activePlan(owner.id)) cancelPlan(owner);
  putSetting("payment_mode", "sandbox");
  const billed = subscribe(owner, "starter", "monthly");
  pay(billed.id, 9900, "sub-renewal-remind");
  const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
  run("UPDATE business_subscriptions SET period_end = ?, renewal_notified_at = NULL WHERE id = ?", soon, billed.id);
  assert.equal(remindExpiringSubscriptions(7), 1);
  assert.ok(get<{ renewal_notified_at: string | null }>("SELECT renewal_notified_at FROM business_subscriptions WHERE id = ?", billed.id)?.renewal_notified_at);
  assert.equal(
    get<{ c: number }>(
      "SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND notification_type = 'subscription' AND title = 'Subscription renewing soon'",
      owner.id,
    )?.c ?? 0,
    1,
  );
  assert.equal(remindExpiringSubscriptions(7), 0);
  assert.equal(
    get<{ c: number }>(
      "SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND notification_type = 'subscription' AND title = 'Subscription renewing soon'",
      owner.id,
    )?.c ?? 0,
    1,
  );
  assert.ok(get<{ id: string }>("SELECT id FROM schema_migrations WHERE id = ?", "0031_renewal_reminder"));
  cancelPlan(owner);
  putSetting("payment_mode", "disabled");
});

test("familySlotLimit reads family_slots entitlement", () => {
  putSetting("payment_mode", "disabled");
  assert.equal(familySlotLimit(customer.id), 0);
  if (activePlan(customer.id)) cancelPlan(customer);
  subscribe(customer, "personal_family");
  assert.equal(familySlotLimit(customer.id), 3);
  cancelPlan(customer);
  subscribe(customer, "personal_premium");
  assert.equal(familySlotLimit(customer.id), 5);
  cancelPlan(customer);
});

test("SafeTrack invites enforce the household owner's familySlotLimit", () => {
  putSetting("payment_mode", "disabled");
  if (activePlan(customer.id)) cancelPlan(customer);
  const home = createHousehold(customer, "Family slots home");
  assert.throws(
    () => inviteAdult(customer, home, owner.email),
    (error: unknown) => error instanceof AppError && error.status === 403 && /family plan|slot/i.test(error.message),
  );
  subscribe(customer, "personal_family");
  assert.equal(familySlotLimit(customer.id), 3);
  const guestA = account("slot-a");
  const guestB = account("slot-b");
  const guestC = account("slot-c");
  inviteAdult(customer, home, guestA.email);
  inviteAdult(customer, home, guestB.email);
  assert.throws(
    () => inviteAdult(customer, home, guestC.email),
    (error: unknown) => error instanceof AppError && error.status === 403 && /slot limit/i.test(error.message),
  );
  const pending = get<{ id: string }>(
    "SELECT id FROM st_invitations WHERE household_id = ? AND email = ? AND status = 'pending'",
    home,
    guestA.email.toLowerCase(),
  );
  acceptInvite(guestA, pending!.id);
  assert.equal(get<{ c: number }>("SELECT COUNT(*) as c FROM st_members WHERE household_id = ? AND membership_status = 'active'", home)?.c, 2);

  const usage = householdSlotUsage(customer, home);
  assert.equal(usage.slot_limit, 3);
  assert.equal(usage.members, 2);
  assert.equal(usage.pending_invites, 1);
  assert.equal(usage.reserved, 3);
  assert.equal(usage.slots_remaining, 0);
  assert.equal(usage.viewer_is_owner, true);
  const safety = mySafety(customer);
  assert.equal(safety.familySlots?.household_id, home);
  assert.equal(safety.familySlots?.slots_remaining, 0);

  cancelPlan(customer);
});
