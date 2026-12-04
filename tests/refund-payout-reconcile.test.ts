import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import {
  decideRoleRequest,
  loadUser,
  registerAccount,
  requestPrivilegedRole,
  verifyEmail,
  type SessionUser,
} from "../src/server/auth";
import { createEvent, publishEvent } from "../src/server/city";
import { createOrder, createProduct, moderateProduct } from "../src/server/commerce";
import { setPlanPrice, subscribe } from "../src/server/commercial";
import { all, get } from "../src/server/db";
import { AppError } from "../src/server/errors";
import { useTestDatabase } from "../src/server/init";
import {
  applyPaymentWebhook,
  markPayoutObligationPaidOffline,
  processTicketRefundOffline,
} from "../src/server/payments";
import { grantRole } from "../src/server/permissions";
import { addTicketType, createTicketOrder, requestTicketRefund } from "../src/server/platform";
import { putSetting } from "../src/server/store";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-refund-payout-"));

let buyer: SessionUser;
let seller: SessionUser;
let organiser: SessionUser;
let admin: SessionUser;
let schoolBuyer: SessionUser;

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

function approve(user: SessionUser, roleName: string): void {
  requestPrivilegedRole(user, roleName);
  const request = get<{ id: string }>(
    "SELECT id FROM role_requests WHERE user_id = ? AND role_name = ? AND status = 'pending'",
    user.id,
    roleName,
  );
  decideRoleRequest(admin, request!.id, true);
}

function payTicket(orderId: string, cents: number, eventId: string): void {
  const body = JSON.stringify({
    event_id: eventId,
    type: "payment.succeeded",
    reference_type: "ticket",
    reference_id: orderId,
    amount_cents: cents,
    currency: "ZAR",
  });
  const signature = createHmac("sha256", "test-secret").update(body).digest("hex");
  assert.equal(applyPaymentWebhook(body, signature).status, "processed");
}

before(() => {
  useTestDatabase(dir);
  process.env.PAYMENT_WEBHOOK_SECRET = "test-secret";
  putSetting("payment_mode", "enabled");
  putSetting("payment_webhook_secret", "test-secret");
  buyer = account("buyer");
  seller = account("seller");
  organiser = account("organiser");
  admin = account("admin");
  schoolBuyer = account("school");
  grantRole(admin.id, "administrator");
  admin = loadUser(admin.id)!;
  approve(seller, "seller");
  grantRole(organiser.id, "event_organiser");
  seller = loadUser(seller.id)!;
  organiser = loadUser(organiser.id)!;
});

test("paid_offline requires payments.reconcile (or admin) and a non-empty audit note", () => {
  const product = createProduct(seller, {
    title: "Reconcile lamp",
    description: "Used only to assert paid_offline permission and notes gates.",
    priceRands: "40.00",
    condition: "used",
  });
  moderateProduct(admin, product.id, "publish");
  const order = createOrder(buyer, product.id, 1, "collection");
  const body = JSON.stringify({
    event_id: `reconcile-offline-${order.id}`,
    type: "payment.succeeded",
    reference_type: "order",
    reference_id: order.id,
    amount_cents: 4000,
    currency: "ZAR",
  });
  const signature = createHmac("sha256", "test-secret").update(body).digest("hex");
  assert.equal(applyPaymentWebhook(body, signature).status, "processed");

  const obligation = get<{ id: string; status: string }>(
    "SELECT id, status FROM payout_obligations WHERE reference_type = 'order' AND reference_id = ?",
    order.id,
  );
  assert.ok(obligation);
  assert.equal(obligation.status, "owed");

  assert.throws(
    () => markPayoutObligationPaidOffline(buyer, obligation.id, "buyer note"),
    (error: unknown) => error instanceof AppError && error.status === 403,
  );
  assert.throws(
    () => markPayoutObligationPaidOffline(admin, obligation.id, "   "),
    (error: unknown) => error instanceof AppError && error.status === 400 && /audit note/i.test(error.message),
  );
  assert.throws(
    () => markPayoutObligationPaidOffline(admin, obligation.id, null),
    (error: unknown) => error instanceof AppError && error.status === 400,
  );

  markPayoutObligationPaidOffline(admin, obligation.id, "EFT proof reconcile-1");
  assert.equal(
    get<{ status: string }>("SELECT status FROM payout_obligations WHERE id = ?", obligation.id)?.status,
    "paid_offline",
  );
  const notes = get<{ notes: string }>("SELECT notes FROM payout_obligations WHERE id = ?", obligation.id)?.notes || "";
  assert.match(notes, /EFT proof reconcile-1/);
});

test("ticket refund_requested can be marked processed offline via requestRefund path", () => {
  const event = createEvent(organiser, {
    title: "Refund night",
    description: "Automated suite event for offline ticket refund processing.",
    category: "music",
    start: "2026-12-20T18:00:00.000Z",
  });
  publishEvent(admin, event.id);
  const ticketTypeId = addTicketType(organiser, event.id, { name: "General", priceCents: 2500, capacity: 5 });
  const held = createTicketOrder(buyer, ticketTypeId, 1);
  payTicket(held.id, 2500, `ticket-refund-${held.id}`);
  const issued = get<{ code: string; status: string }>("SELECT code, status FROM issued_tickets WHERE order_id = ?", held.id);
  assert.ok(issued?.code);
  assert.equal(issued.status, "issued");

  requestTicketRefund(buyer, issued.code, "Show cancelled — need a refund please");
  assert.equal(
    get<{ status: string }>("SELECT status FROM issued_tickets WHERE code = ?", issued.code)?.status,
    "refund_requested",
  );

  assert.throws(
    () => processTicketRefundOffline(buyer, issued.code, "nope"),
    (error: unknown) => error instanceof AppError && error.status === 403,
  );
  assert.throws(
    () => processTicketRefundOffline(admin, issued.code, "  "),
    (error: unknown) => error instanceof AppError && error.status === 400 && /audit note/i.test(error.message),
  );

  const refundId = processTicketRefundOffline(admin, issued.code, "Cashier EFT reverse #88");
  assert.ok(refundId);
  assert.equal(
    get<{ status: string }>("SELECT status FROM issued_tickets WHERE code = ?", issued.code)?.status,
    "refunded",
  );
  assert.equal(
    get<{ status: string }>("SELECT status FROM refunds WHERE id = ?", refundId)?.status,
    "processed_offline",
  );
  assert.equal(
    get<{ status: string }>("SELECT status FROM payments WHERE reference_type = 'ticket' AND reference_id = ?", held.id)?.status,
    "refunded",
  );
  assert.equal(
    get<{ payment_status: string }>("SELECT payment_status FROM ticket_orders WHERE id = ?", held.id)?.payment_status,
    "refunded",
  );
});

test("multi-seat ticket refund stays partially_refunded until the last seat", () => {
  const event = createEvent(organiser, {
    title: "Two seat refund night",
    description: "Automated suite event for proportional multi-seat offline ticket refunds.",
    category: "music",
    start: "2026-12-21T18:00:00.000Z",
  });
  publishEvent(admin, event.id);
  const ticketTypeId = addTicketType(organiser, event.id, { name: "Pair", priceCents: 2000, capacity: 10 });
  const held = createTicketOrder(buyer, ticketTypeId, 2);
  payTicket(held.id, 4000, `ticket-multi-${held.id}`);
  const seats = all<{ code: string }>("SELECT code FROM issued_tickets WHERE order_id = ? ORDER BY code", held.id);
  assert.equal(seats.length, 2);

  requestTicketRefund(buyer, seats[0]!.code, "One seat cannot attend");
  const first = processTicketRefundOffline(admin, seats[0]!.code, "Partial EFT seat 1");
  assert.ok(first);
  assert.equal(
    get<{ status: string }>("SELECT status FROM payments WHERE reference_type = 'ticket' AND reference_id = ?", held.id)?.status,
    "partially_refunded",
  );
  assert.equal(
    get<{ payment_status: string }>("SELECT payment_status FROM ticket_orders WHERE id = ?", held.id)?.payment_status,
    "paid",
  );
  assert.equal(
    get<{ c: number }>("SELECT amount_cents as c FROM refunds WHERE id = ?", first)?.c,
    2000,
  );

  requestTicketRefund(buyer, seats[1]!.code, "Second seat also cancelled");
  const second = processTicketRefundOffline(admin, seats[1]!.code, "Final EFT seat 2");
  assert.ok(second);
  assert.equal(
    get<{ status: string }>("SELECT status FROM payments WHERE reference_type = 'ticket' AND reference_id = ?", held.id)?.status,
    "refunded",
  );
  assert.equal(
    get<{ payment_status: string }>("SELECT payment_status FROM ticket_orders WHERE id = ?", held.id)?.payment_status,
    "refunded",
  );
});

test("school_network checkout stays closed until an administrator sets a price", () => {
  assert.throws(() => subscribe(schoolBuyer, "school_network"), /closed/);
  setPlanPrice(admin, "school_network", 120000);
  const sub = subscribe(schoolBuyer, "school_network");
  assert.equal(sub.status, "unpaid");
  assert.equal(sub.amountCents, 120000);
});
