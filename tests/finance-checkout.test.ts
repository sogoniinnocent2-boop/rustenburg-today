import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, before, test } from "node:test";
import { decideRoleRequest, loadUser, registerAccount, requestPrivilegedRole, verifyEmail, type SessionUser } from "../src/server/auth";
import { createOrder, createProduct, moderateProduct } from "../src/server/commerce";
import { get } from "../src/server/db";
import { AppError } from "../src/server/errors";
import { analyticsSnapshot, assertPaystackCheckoutEnabled, confirmPaystackReturn, financeSnapshot, setFinanceFeeSettings } from "../src/server/finance";
import { useTestDatabase } from "../src/server/init";
import { paymentProviderStatus } from "../src/server/payments";
import { grantRole } from "../src/server/permissions";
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
  assert.equal(snap.marketplaceCommissionBps, 0);
  assert.equal(snap.ticketServiceFeeBps, 0);
  assert.match(snap.marketplaceCommissionNote, /not configured as revenue until payouts exist/i);
  const analytics = analyticsSnapshot(admin);
  assert.equal(analytics.available, true);
  assert.equal(analytics.pageViews7Days, 0);
  assert.equal(analytics.pageViews30Days, 0);
  assert.deepEqual(analytics.last7Days, []);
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
