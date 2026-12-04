import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, before, test } from "node:test";
import { decideRoleRequest, loadUser, registerAccount, requestPrivilegedRole, verifyEmail, type SessionUser } from "../src/server/auth";
import { createEvent, publishEvent } from "../src/server/city";
import { createOrder, createProduct, moderateProduct } from "../src/server/commerce";
import { get, run } from "../src/server/db";
import { AppError } from "../src/server/errors";
import { createHmac } from "node:crypto";
import { analyticsSnapshot, assertPaystackCheckoutEnabled, confirmPaystackReturn, financeSnapshot, setFinanceFeeSettings, setPaymentModeSetting } from "../src/server/finance";
import { useTestDatabase } from "../src/server/init";
import {
  applyPaymentWebhook,
  getMyPayoutBankProfile,
  getPayoutBankProfileForSettlement,
  getPayoutBankProfileSummary,
  listMyPayoutObligations,
  listMyPayoutObligationsCsv,
  listOwedPayoutObligations,
  markPayoutBankReviewedOffline,
  markPayoutObligationPaidOffline,
  paymentProviderStatus,
  inspectPaystackTransferCapability,
  payoutBalanceSummary,
  reconcilePayoutObligation,
  schedulePaystackTransfer,
  upsertPayoutBankProfile,
} from "../src/server/payments";
import { grantRole } from "../src/server/permissions";
import { addTicketType, createTicketOrder, releaseExpiredTicketHolds } from "../src/server/platform";
import { putSetting, setting } from "../src/server/store";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-finance-"));

let buyer: SessionUser;
let seller: SessionUser;
let admin: SessionUser;
let originalFetch: typeof fetch;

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

before(() => {
  useTestDatabase(dir);
  process.env.PAYMENT_WEBHOOK_SECRET = "test-secret";
  delete process.env.PAYMENT_PROVIDER;
  delete process.env.PAYSTACK_SECRET_KEY;
  originalFetch = globalThis.fetch;
  seller = account("seller");
  buyer = account("buyer");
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

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.PAYMENT_PROVIDER;
  delete process.env.PAYSTACK_SECRET_KEY;
  putSetting("payment_mode", "disabled");
  putSetting("marketplace_commission_bps", "");
  putSetting("ticket_service_fee_bps", "");
});

test("financeSnapshot returns zeros for an empty ledger and requires admin.access", () => {
  assert.throws(() => financeSnapshot(buyer), (error: unknown) => error instanceof AppError && error.status === 403);
  const snap = financeSnapshot(admin);
  assert.deepEqual(snap.verifiedPayments, []);
  assert.equal(snap.refunds.requested.count, 0);
  assert.equal(snap.refunds.requested.cents, 0);
  assert.equal(snap.refunds.processed.count, 0);
  assert.equal(snap.refunds.processed.cents, 0);
  assert.equal(snap.unpaidOrders, 0);
  assert.equal(snap.unpaidTicketOrders, 0);
  assert.equal(snap.abandonedTicketHolds, 0);
  assert.equal(snap.abandonedOrders, 0);
  assert.equal(snap.owedPayoutObligations.count, 0);
  assert.equal(snap.owedPayoutObligations.netCents, 0);
  assert.equal(snap.owedPayoutObligations.grossCents, 0);
  assert.deepEqual(snap.expiringSubscriptions, []);
  assert.equal(snap.marketplaceCommissionBps, 0);
  assert.equal(snap.ticketServiceFeeBps, 0);
  assert.deepEqual(snap.subscriptionsByPlan, []);
  assert.match(snap.marketplaceCommissionNote, /owed payout obligations/i);
  const analytics = analyticsSnapshot(admin);
  assert.equal(analytics.available, true);
  assert.equal(analytics.pageViews7Days, 0);
  assert.equal(analytics.pageViews30Days, 0);
  assert.deepEqual(analytics.last7Days, []);
});

test("financeSnapshot counts abandoned ticket holds and stale unpaid marketplace orders", () => {
  grantRole(seller.id, "event_organiser");
  grantRole(buyer.id, "ticket_buyer");
  const refreshedSeller = loadUser(seller.id)!;
  const refreshedBuyer = loadUser(buyer.id)!;

  const product = createProduct(refreshedSeller, {
    title: "Abandoned lamp",
    description: "A test listing used only for abandoned-order finance counts.",
    priceRands: "40.00",
    condition: "used",
  });
  moderateProduct(admin, product.id, "publish");
  const order = createOrder(refreshedBuyer, product.id, 1, "collection");
  const stale = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
  run("UPDATE marketplace_orders SET created_at = ? WHERE id = ?", stale, order.id);

  const event = createEvent(refreshedSeller, {
    title: "Abandoned hold night",
    description: "A test event used only for abandoned ticket hold finance counts.",
    category: "music",
    start: "2026-12-20T18:00:00.000Z",
  });
  publishEvent(admin, event.id);
  const ticketId = addTicketType(refreshedSeller, event.id, { name: "Hold", priceCents: 1200, capacity: 2 });
  const parked = createTicketOrder(refreshedBuyer, ticketId, 1);
  run("UPDATE ticket_orders SET created_at = ? WHERE id = ?", "2000-01-01T00:00:00.000Z", parked.id);
  assert.equal(releaseExpiredTicketHolds() >= 1, true);

  const snap = financeSnapshot(admin);
  assert.equal(snap.abandonedOrders >= 1, true);
  assert.equal(snap.abandonedTicketHolds >= 1, true);
  assert.equal(snap.unpaidOrders >= 1, true);
  // Leave no unpaid residue for later finance assertions in this file.
  run("UPDATE marketplace_orders SET payment_status = 'cancelled', order_status = 'cancelled' WHERE id = ?", order.id);
});

test("admin can set marketplace_commission_bps and ticket_service_fee_bps", () => {
  assert.throws(
    () => setFinanceFeeSettings(buyer, { marketplaceCommissionBps: "250", ticketServiceFeeBps: "150" }),
    (error: unknown) => error instanceof AppError && error.status === 403,
  );
  assert.throws(
    () => setFinanceFeeSettings(admin, { marketplaceCommissionBps: "12.5", ticketServiceFeeBps: "10" }),
    (error: unknown) => error instanceof AppError && error.status === 400,
  );
  setFinanceFeeSettings(admin, { marketplaceCommissionBps: "250", ticketServiceFeeBps: "150" });
  assert.equal(setting("marketplace_commission_bps"), "250");
  assert.equal(setting("ticket_service_fee_bps"), "150");
  const snap = financeSnapshot(admin);
  assert.equal(snap.marketplaceCommissionBps, 250);
  assert.equal(snap.ticketServiceFeeBps, 150);
});

test("admin can set payment_mode to sandbox; live needs LIVE confirmation", () => {
  assert.throws(
    () => setPaymentModeSetting(buyer, "sandbox"),
    (error: unknown) => error instanceof AppError && error.status === 403,
  );
  setPaymentModeSetting(admin, "sandbox");
  assert.equal(setting("payment_mode", "disabled"), "sandbox");
  assert.throws(
    () => setPaymentModeSetting(admin, "live", "yes"),
    (error: unknown) => error instanceof AppError && error.status === 400 && /LIVE/i.test(error.message),
  );
  setPaymentModeSetting(admin, "live", "LIVE");
  assert.equal(setting("payment_mode", "disabled"), "live");
  setPaymentModeSetting(admin, "disabled");
  assert.equal(setting("payment_mode", "disabled"), "disabled");
});

test("paystackCheckoutAction gate stays blocked when provider is disabled", () => {
  process.env.PAYMENT_PROVIDER = "paystack";
  putSetting("payment_mode", "sandbox");
  assert.equal(paymentProviderStatus().enabled, false);
  assert.throws(
    () => assertPaystackCheckoutEnabled(),
    (error: unknown) => error instanceof AppError && error.status === 503 && /PAYSTACK_SECRET_KEY/.test(error.message),
  );
  delete process.env.PAYMENT_PROVIDER;
  putSetting("payment_mode", "disabled");
  assert.throws(
    () => assertPaystackCheckoutEnabled(),
    (error: unknown) => error instanceof AppError && error.status === 503,
  );
});

test("confirmPaystackReturn never invents paid state and can verify via mock", async () => {
  const empty = await confirmPaystackReturn(undefined);
  assert.equal(empty.ok, false);
  assert.equal(empty.markedPaidByReturnPage, false);
  assert.match(empty.message, /does not mark/i);

  process.env.PAYMENT_PROVIDER = "paystack";
  process.env.PAYSTACK_SECRET_KEY = "sk_test_return";
  putSetting("payment_mode", "sandbox");

  const product = createProduct(seller, {
    title: "Return kettle",
    description: "Used only by the finance-checkout suite.",
    priceRands: "40.00",
    condition: "used",
    categorySlug: "electronics",
  });
  moderateProduct(admin, product.id, "publish");
  const order = createOrder(buyer, product.id, 1, "collection");

  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        status: true,
        data: {
          id: 778899,
          status: "success",
          amount: 4000,
          currency: "ZAR",
          reference: "rt_return_order",
          metadata: {
            reference_type: "order",
            reference_id: order.id,
            user_id: buyer.id,
          },
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    )) as typeof fetch;

  const verified = await confirmPaystackReturn("rt_return_order");
  assert.equal(verified.ok, true);
  assert.equal(verified.markedPaidByReturnPage, false);
  assert.equal(verified.status, "processed");
  assert.equal(get<{ payment_status: string }>("SELECT payment_status FROM marketplace_orders WHERE id = ?", order.id)?.payment_status, "paid");

  const snap = financeSnapshot(admin);
  assert.equal(snap.unpaidOrders, 0);
  assert.ok(snap.verifiedPayments.some((line) => line.reference_type === "order" && line.payments >= 1));
});

test("fulfilVerifiedPayment creates owed payout obligations for marketplace and ticket orders", () => {
  setFinanceFeeSettings(admin, { marketplaceCommissionBps: "250", ticketServiceFeeBps: "150" });
  grantRole(seller.id, "event_organiser");
  grantRole(buyer.id, "ticket_buyer");
  const organiser = loadUser(seller.id)!;
  const ticketBuyer = loadUser(buyer.id)!;

  const product = createProduct(seller, {
    title: "Payout kettle",
    description: "Used only to assert seller payout obligations after webhook fulfilment.",
    priceRands: "100.00",
    condition: "used",
  });
  moderateProduct(admin, product.id, "publish");
  const order = createOrder(buyer, product.id, 1, "collection");

  const orderBody = JSON.stringify({
    event_id: `payout-order-${order.id}`,
    type: "payment.succeeded",
    reference_type: "order",
    reference_id: order.id,
    amount_cents: 10000,
    currency: "ZAR",
  });
  const orderSig = createHmac("sha256", "test-secret").update(orderBody).digest("hex");
  assert.equal(applyPaymentWebhook(orderBody, orderSig).status, "processed");

  const orderObligation = get<{
    beneficiary_user_id: string;
    gross_cents: number;
    fee_cents: number;
    net_cents: number;
    status: string;
  }>("SELECT beneficiary_user_id, gross_cents, fee_cents, net_cents, status FROM payout_obligations WHERE reference_type = 'order' AND reference_id = ?", order.id);
  assert.ok(orderObligation);
  assert.equal(orderObligation.beneficiary_user_id, seller.id);
  assert.equal(orderObligation.gross_cents, 10000);
  assert.equal(orderObligation.fee_cents, 250); // round(10000 * 250 / 10000)
  assert.equal(orderObligation.net_cents, 9750);
  assert.equal(orderObligation.status, "owed");

  const event = createEvent(organiser, {
    title: "Payout night",
    description: "Used only to assert organiser payout obligations after ticket webhook fulfilment.",
    category: "music",
    start: "2026-12-22T18:00:00.000Z",
  });
  publishEvent(admin, event.id);
  const ticketId = addTicketType(organiser, event.id, { name: "VIP", priceCents: 2000, capacity: 10 });
  const ticketOrder = createTicketOrder(ticketBuyer, ticketId, 1);

  const ticketBody = JSON.stringify({
    event_id: `payout-ticket-${ticketOrder.id}`,
    type: "payment.succeeded",
    reference_type: "ticket",
    reference_id: ticketOrder.id,
    amount_cents: 2000,
    currency: "ZAR",
  });
  const ticketSig = createHmac("sha256", "test-secret").update(ticketBody).digest("hex");
  assert.equal(applyPaymentWebhook(ticketBody, ticketSig).status, "processed");

  const ticketObligation = get<{
    beneficiary_user_id: string;
    fee_cents: number;
    net_cents: number;
    status: string;
  }>("SELECT beneficiary_user_id, fee_cents, net_cents, status FROM payout_obligations WHERE reference_type = 'ticket' AND reference_id = ?", ticketOrder.id);
  assert.ok(ticketObligation);
  assert.equal(ticketObligation.beneficiary_user_id, organiser.id);
  assert.equal(ticketObligation.fee_cents, 30); // round(2000 * 150 / 10000)
  assert.equal(ticketObligation.net_cents, 1970);
  assert.equal(ticketObligation.status, "owed");

  const snap = financeSnapshot(admin);
  assert.ok(snap.owedPayoutObligations.count >= 2);
  assert.ok(snap.owedPayoutObligations.netCents >= 9750 + 1970);

  // Fulfilment never auto-marks paid_offline
  assert.equal(listOwedPayoutObligations().some((row) => row.reference_id === order.id), true);
});

test("admin can mark payout obligation paid_offline with payments.reconcile", () => {
  setFinanceFeeSettings(admin, { marketplaceCommissionBps: "100", ticketServiceFeeBps: "0" });
  const product = createProduct(seller, {
    title: "Offline payout lamp",
    description: "Used only to assert manual paid_offline marking for payout obligations.",
    priceRands: "50.00",
    condition: "used",
  });
  moderateProduct(admin, product.id, "publish");
  const order = createOrder(buyer, product.id, 1, "collection");
  const body = JSON.stringify({
    event_id: `payout-offline-${order.id}`,
    type: "payment.succeeded",
    reference_type: "order",
    reference_id: order.id,
    amount_cents: 5000,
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
    () => markPayoutObligationPaidOffline(buyer, obligation.id, "nope"),
    (error: unknown) => error instanceof AppError && error.status === 403,
  );

  markPayoutObligationPaidOffline(admin, obligation.id, "EFT proof #42");
  assert.equal(
    get<{ status: string }>("SELECT status FROM payout_obligations WHERE id = ?", obligation.id)?.status,
    "paid_offline",
  );
  assert.equal(listOwedPayoutObligations().some((row) => row.id === obligation.id), false);

  const snap = financeSnapshot(admin);
  assert.equal(
    get<{ c: number }>("SELECT COUNT(*) as c FROM payout_obligations WHERE id = ? AND status = 'owed'", obligation.id)?.c,
    0,
  );
  void snap;
});

test("seller statement lists beneficiary payout obligations read-only", () => {
  setFinanceFeeSettings(admin, { marketplaceCommissionBps: "200", ticketServiceFeeBps: "0" });
  const product = createProduct(seller, {
    title: "Statement desk lamp",
    description: "Used only to assert seller statement listing of payout obligations.",
    priceRands: "80.00",
    condition: "new",
  });
  moderateProduct(admin, product.id, "publish");
  const order = createOrder(buyer, product.id, 1, "collection");
  const body = JSON.stringify({
    event_id: `payout-statement-${order.id}`,
    type: "payment.succeeded",
    reference_type: "order",
    reference_id: order.id,
    amount_cents: 8000,
    currency: "ZAR",
  });
  const signature = createHmac("sha256", "test-secret").update(body).digest("hex");
  assert.equal(applyPaymentWebhook(body, signature).status, "processed");

  const mine = listMyPayoutObligations(seller.id);
  assert.ok(mine.some((row) => row.reference_id === order.id && row.status === "owed"));
  const line = mine.find((row) => row.reference_id === order.id)!;
  assert.equal(line.gross_cents, 8000);
  assert.equal(line.fee_cents, 160);
  assert.equal(line.net_cents, 7840);
  assert.equal(listMyPayoutObligations(buyer.id).some((row) => row.reference_id === order.id), false);
  const csv = listMyPayoutObligationsCsv(seller.id);
  assert.match(csv, /^id,reference_type,reference_id,gross_cents,fee_cents,net_cents,status,created_at,notes\n/);
  assert.match(csv, new RegExp(`${order.id},8000,160,7840,owed`));
});

test("payout bank profile captures offline settlement details without claiming Transfer", () => {
  assert.equal(getMyPayoutBankProfile(seller.id), null);
  const saved = upsertPayoutBankProfile(seller, {
    accountName: "Seller Trading CC",
    bankName: "FNB",
    accountNumber: "62-0123-4567",
    bankCode: "250655",
  });
  assert.equal(saved.account_number, "6201234567");
  assert.equal(saved.account_last4, "4567");
  assert.equal(saved.bank_code, "250655");
  assert.ok(get<{ id: string }>("SELECT id FROM schema_migrations WHERE id = ?", "0034_payout_bank_profiles"));

  const mine = getMyPayoutBankProfile(seller.id);
  assert.equal(mine?.account_name, "Seller Trading CC");
  assert.equal(mine?.account_number, "6201234567");

  const summary = getPayoutBankProfileSummary(seller.id);
  assert.equal(summary?.account_last4, "4567");
  assert.equal(summary && "account_number" in summary, false);

  assert.throws(
    () => getPayoutBankProfileForSettlement(buyer, seller.id),
    (error: unknown) => error instanceof AppError && error.status === 403,
  );
  const forAdmin = getPayoutBankProfileForSettlement(admin, seller.id);
  assert.equal(forAdmin?.account_number, "6201234567");

  assert.throws(
    () => upsertPayoutBankProfile(seller, { accountName: "X", bankName: "FNB", accountNumber: "12" }),
    (error: unknown) => error instanceof AppError && error.status === 400,
  );

  assert.equal(getMyPayoutBankProfile(seller.id)?.kyc_status, "unverified");
  assert.throws(
    () => markPayoutBankReviewedOffline(buyer, seller.id, "nope"),
    (error: unknown) => error instanceof AppError && error.status === 403,
  );
  assert.throws(
    () => markPayoutBankReviewedOffline(admin, seller.id, "  "),
    (error: unknown) => error instanceof AppError && error.status === 400,
  );
  markPayoutBankReviewedOffline(admin, seller.id, "Matched ID to account name offline");
  assert.equal(getPayoutBankProfileSummary(seller.id)?.kyc_status, "reviewed_offline");
  assert.ok(get<{ id: string }>("SELECT id FROM schema_migrations WHERE id = ?", "0035_payout_bank_kyc_status"));
  // Seller edits reset review — never invent lasting KYC.
  upsertPayoutBankProfile(seller, {
    accountName: "Seller Trading CC",
    bankName: "FNB",
    accountNumber: "6201234567",
    bankCode: "250655",
  });
  assert.equal(getMyPayoutBankProfile(seller.id)?.kyc_status, "unverified");
});

test("schedulePaystackTransfer stays 501 until Transfer is authorised", async () => {
  assert.ok(get<{ id: string }>("SELECT id FROM schema_migrations WHERE id = ?", "0036_payout_transfer_columns"));
  assert.ok(get<{ id: string }>("SELECT id FROM schema_migrations WHERE id = ?", "0037_payout_transfer_recipient"));
  await assert.rejects(
    () => schedulePaystackTransfer(admin, "00000000-0000-4000-8000-000000000001"),
    (error: unknown) =>
      error instanceof AppError && error.status === 501 && /Transfer is not authorised|PAYSTACK_TRANSFERS_ENABLED/i.test(error.message),
  );
});

test("payoutBalanceSummary and reconcilePayoutObligation link obligations to verified payments", () => {
  setFinanceFeeSettings(admin, { marketplaceCommissionBps: "100", ticketServiceFeeBps: "0" });
  const product = createProduct(seller, {
    title: "Reconcile link lamp",
    description: "Used only to assert obligation-to-payment reconciliation.",
    priceRands: "50.00",
    condition: "new",
  });
  moderateProduct(admin, product.id, "publish");
  const order = createOrder(buyer, product.id, 1, "collection");
  const body = JSON.stringify({
    event_id: `reconcile-link-${order.id}`,
    type: "payment.succeeded",
    reference_type: "order",
    reference_id: order.id,
    amount_cents: 5000,
    currency: "ZAR",
  });
  const signature = createHmac("sha256", "test-secret").update(body).digest("hex");
  assert.equal(applyPaymentWebhook(body, signature).status, "processed");
  const obligation = get<{ id: string }>(
    "SELECT id FROM payout_obligations WHERE reference_type = 'order' AND reference_id = ?",
    order.id,
  );
  assert.ok(obligation);
  const linked = reconcilePayoutObligation(obligation.id);
  assert.equal(linked.ok, true);
  assert.match(linked.reason, /matches a verified payment/i);
  const balance = payoutBalanceSummary(seller.id);
  assert.ok(balance.owedCount >= 1);
  assert.equal(balance.transferProviderReady, false);
  assert.match(balance.transferProviderReason, /Transfer disabled|PAYSTACK_TRANSFERS_ENABLED/i);
  const capability = inspectPaystackTransferCapability();
  assert.equal(capability.transfersFlagEnabled, false);
  assert.equal(capability.canAttemptTransferApi, false);
  assert.ok(capability.blockers.some((row) => /PAYSTACK_TRANSFERS_ENABLED/i.test(row)));
});
