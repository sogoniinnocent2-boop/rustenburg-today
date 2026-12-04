import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, before, test } from "node:test";
import { decideRoleRequest, loadUser, registerAccount, requestPrivilegedRole, verifyEmail, type SessionUser } from "../src/server/auth";
import { createOrder, createProduct, moderateProduct, refuseBrowserPayment } from "../src/server/commerce";
import { get } from "../src/server/db";
import { AppError } from "../src/server/errors";
import { useTestDatabase } from "../src/server/init";
import {
  applyPaystackWebhook,
  initializePaystackPayment,
  paymentProviderStatus,
  signPaystackWebhookBody,
  verifyPaystackRequestSignatures,
  verifyPaystackTransaction,
} from "../src/server/payments";
import { grantRole } from "../src/server/permissions";
import { putSetting } from "../src/server/store";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-paystack-"));

let seller: SessionUser;
let buyer: SessionUser;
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
  delete process.env.PAYSTACK_PUBLIC_KEY;
  delete process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY;
  delete process.env.PAYSTACK_WEBHOOK_SECRET;
  originalFetch = globalThis.fetch;
  seller = account("seller");
  buyer = account("buyer");
  admin = account("admin");
  grantRole(admin.id, "administrator");
  grantRole(buyer.id, "buyer");
  admin = loadUser(admin.id)!;
  requestPrivilegedRole(seller, "seller");
  const request = get<{ id: string }>("SELECT id FROM role_requests WHERE user_id = ? AND role_name = 'seller' AND status = 'pending'", seller.id);
  decideRoleRequest(admin, request!.id, true);
  seller = loadUser(seller.id)!;
  buyer = loadUser(buyer.id)!;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.PAYMENT_PROVIDER;
  delete process.env.PAYSTACK_SECRET_KEY;
  delete process.env.PAYSTACK_PUBLIC_KEY;
  delete process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY;
  delete process.env.PAYSTACK_WEBHOOK_SECRET;
  putSetting("payment_mode", "disabled");
});

test("paymentProviderStatus stays disabled without Paystack keys", () => {
  process.env.PAYMENT_PROVIDER = "paystack";
  putSetting("payment_mode", "sandbox");
  const status = paymentProviderStatus();
  assert.equal(status.provider, "paystack");
  assert.equal(status.enabled, false);
  assert.match(status.reason, /PAYSTACK_SECRET_KEY/);
});

test("paymentProviderStatus enables only with provider, secret, and sandbox|live mode", () => {
  process.env.PAYMENT_PROVIDER = "paystack";
  process.env.PAYSTACK_SECRET_KEY = "sk_test_example";
  putSetting("payment_mode", "disabled");
  assert.equal(paymentProviderStatus().enabled, false);
  putSetting("payment_mode", "sandbox");
  const status = paymentProviderStatus();
  assert.equal(status.enabled, true);
  assert.equal(status.provider, "paystack");
  putSetting("payment_mode", "live");
  assert.equal(paymentProviderStatus().enabled, true);
});

test("refuse-browser-pay still blocks client-side payment confirmation", () => {
  assert.throws(() => refuseBrowserPayment(), /provider/);
});

test("initializePaystackPayment refuses when secret or payment_mode is missing", async () => {
  process.env.PAYMENT_PROVIDER = "paystack";
  delete process.env.PAYSTACK_SECRET_KEY;
  putSetting("payment_mode", "sandbox");
  await assert.rejects(
    () =>
      initializePaystackPayment({
        email: buyer.email,
        amountCents: 1000,
        referenceType: "order",
        referenceId: crypto.randomUUID(),
        userId: buyer.id,
        callbackUrl: "http://127.0.0.1:3000/en/payments/return",
      }),
    (error: unknown) => error instanceof AppError && error.status === 503 && /PAYSTACK_SECRET_KEY/.test(error.message),
  );

  process.env.PAYSTACK_SECRET_KEY = "sk_test_example";
  putSetting("payment_mode", "disabled");
  await assert.rejects(
    () =>
      initializePaystackPayment({
        email: buyer.email,
        amountCents: 1000,
        referenceType: "order",
        referenceId: crypto.randomUUID(),
        userId: buyer.id,
        callbackUrl: "http://127.0.0.1:3000/en/payments/return",
      }),
    (error: unknown) => error instanceof AppError && error.status === 503 && /disabled/i.test(error.message),
  );

  delete process.env.PAYMENT_PROVIDER;
  putSetting("payment_mode", "sandbox");
  await assert.rejects(
    () =>
      initializePaystackPayment({
        email: buyer.email,
        amountCents: 1000,
        referenceType: "order",
        referenceId: crypto.randomUUID(),
        userId: buyer.id,
        callbackUrl: "http://127.0.0.1:3000/en/payments/return",
      }),
    (error: unknown) => error instanceof AppError && error.status === 503 && /No payment provider/i.test(error.message),
  );
});

test("initializePaystackPayment creates a pending row and returns Paystack URLs from fetch", async () => {
  process.env.PAYMENT_PROVIDER = "paystack";
  process.env.PAYSTACK_SECRET_KEY = "sk_test_example";
  putSetting("payment_mode", "sandbox");
  const product = createProduct(seller, {
    title: "Paystack kettle",
    description: "A test listing used only by the Paystack suite.",
    priceRands: "120.00",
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
          authorization_url: "https://checkout.paystack.com/test-auth",
          access_code: "access_test",
          reference: "rt_order_fixedref",
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    )) as typeof fetch;

  const result = await initializePaystackPayment({
    email: buyer.email,
    amountCents: 12000,
    referenceType: "order",
    referenceId: order.id,
    userId: buyer.id,
    callbackUrl: "http://127.0.0.1:3000/en/payments/return",
  });
  assert.equal(result.authorizationUrl, "https://checkout.paystack.com/test-auth");
  assert.equal(result.accessCode, "access_test");
  assert.equal(result.reference, "rt_order_fixedref");
  const pending = get<{ status: string; provider: string; amount_cents: number }>(
    "SELECT status, provider, amount_cents FROM payments WHERE reference_id = ? AND status = 'pending'",
    order.id,
  );
  assert.equal(pending?.provider, "paystack");
  assert.equal(pending?.amount_cents, 12000);
});

test("Paystack webhook legacy X-Paystack-Signature verification and charge.success fulfilment", () => {
  process.env.PAYSTACK_SECRET_KEY = "sk_test_webhook";
  putSetting("payment_mode", "sandbox");
  const product = createProduct(seller, {
    title: "Webhook kettle",
    description: "A second test listing for Paystack webhook coverage.",
    priceRands: "80.00",
    condition: "used",
    categorySlug: "electronics",
  });
  moderateProduct(admin, product.id, "publish");
  const order = createOrder(buyer, product.id, 1, "collection");

  const body = JSON.stringify({
    event: "charge.success",
    data: {
      id: 991122,
      reference: "rt_webhook_order",
      amount: 8000,
      currency: "ZAR",
      status: "success",
      metadata: {
        reference_type: "order",
        reference_id: order.id,
        user_id: buyer.id,
      },
    },
  });
  const good = createHmac("sha512", "sk_test_webhook").update(body).digest("hex");
  const bad = "a".repeat(good.length);
  assert.throws(() => applyPaystackWebhook(body, bad), (error: unknown) => error instanceof AppError && error.status === 401);
  assert.throws(() => applyPaystackWebhook(body, null), (error: unknown) => error instanceof AppError && error.status === 401);

  const processed = applyPaystackWebhook(body, { legacySignature: good });
  assert.equal(processed.status, "processed");
  assert.equal(processed.scheme, "x-paystack-signature");
  assert.equal(applyPaystackWebhook(body, { legacySignature: good }).status, "duplicate");
  assert.equal(get<{ payment_status: string }>("SELECT payment_status FROM marketplace_orders WHERE id = ?", order.id)?.payment_status, "paid");
  const ignoredBody = JSON.stringify({ event: "transfer.success", data: {} });
  assert.equal(
    applyPaystackWebhook(ignoredBody, {
      legacySignature: createHmac("sha512", "sk_test_webhook").update(ignoredBody).digest("hex"),
    }).status,
    "ignored",
  );
});

test("Paystack-Signature whsec_ verification rejects replay and prefers modern header", () => {
  process.env.PAYSTACK_SECRET_KEY = "sk_test_legacy_unused_when_modern";
  process.env.PAYSTACK_WEBHOOK_SECRET = "whsec_test_signing_secret";
  putSetting("payment_mode", "sandbox");
  const product = createProduct(seller, {
    title: "Modern signature kettle",
    description: "Covers Paystack-Signature whsec_ HMAC and ±300s replay protection.",
    priceRands: "90.00",
    condition: "used",
    categorySlug: "electronics",
  });
  moderateProduct(admin, product.id, "publish");
  const order = createOrder(buyer, product.id, 1, "collection");
  const body = JSON.stringify({
    event: "charge.success",
    data: {
      id: 778899,
      reference: "rt_modern_sig",
      amount: 9000,
      currency: "ZAR",
      status: "success",
      metadata: { reference_type: "order", reference_id: order.id, user_id: buyer.id },
    },
  });
  const now = Math.floor(Date.now() / 1000);
  const header = signPaystackWebhookBody(body, "whsec_test_signing_secret", { t: now, kid: "whk_test1" });
  assert.equal(
    verifyPaystackRequestSignatures({
      rawBody: body,
      paystackSignatureHeader: header,
      nowSeconds: now,
    }).scheme,
    "paystack-signature",
  );
  assert.throws(
    () =>
      verifyPaystackRequestSignatures({
        rawBody: body,
        paystackSignatureHeader: signPaystackWebhookBody(body, "whsec_test_signing_secret", { t: now - 301 }),
        nowSeconds: now,
      }),
    (error: unknown) => error instanceof AppError && error.status === 401,
  );
  // Modern header present but wrong → do not accept legacy secret-key signature.
  const legacy = createHmac("sha512", "sk_test_legacy_unused_when_modern").update(body).digest("hex");
  assert.throws(
    () =>
      applyPaystackWebhook(body, { paystackSignature: "t=1,v1=whk_x:deadbeef", legacySignature: legacy }, { nowSeconds: now }),
    (error: unknown) => error instanceof AppError && error.status === 401,
  );
  const result = applyPaystackWebhook(body, { paystackSignature: header }, { nowSeconds: now });
  assert.equal(result.status, "processed");
  assert.equal(result.scheme, "paystack-signature");
  assert.equal(get<{ payment_status: string }>("SELECT payment_status FROM marketplace_orders WHERE id = ?", order.id)?.payment_status, "paid");
});

test("orders stay unpaid until a verified Paystack webhook — never invent paid", () => {
  process.env.PAYMENT_PROVIDER = "paystack";
  process.env.PAYSTACK_SECRET_KEY = "sk_test_unpaid";
  putSetting("payment_mode", "sandbox");
  const product = createProduct(seller, {
    title: "Unpaid until verified kettle",
    description: "Proves marketplace orders remain unpaid without a signed charge.success webhook.",
    priceRands: "33.00",
    condition: "used",
    categorySlug: "electronics",
  });
  moderateProduct(admin, product.id, "publish");
  const order = createOrder(buyer, product.id, 1, "collection");
  assert.equal(
    get<{ payment_status: string }>("SELECT payment_status FROM marketplace_orders WHERE id = ?", order.id)?.payment_status,
    "unpaid",
  );
  assert.equal(
    get<{ status: string }>(
      "SELECT status FROM payments WHERE reference_id = ? AND provider = 'paystack' ORDER BY created_at DESC LIMIT 1",
      order.id,
    ),
    undefined,
  );
  const forged = JSON.stringify({
    event: "charge.success",
    data: {
      id: 101010,
      reference: "rt_forged",
      amount: 3300,
      currency: "ZAR",
      status: "success",
      metadata: { reference_type: "order", reference_id: order.id, user_id: buyer.id },
    },
  });
  assert.throws(
    () => applyPaystackWebhook(forged, { legacySignature: "0".repeat(128) }),
    (error: unknown) => error instanceof AppError && error.status === 401,
  );
  assert.equal(
    get<{ payment_status: string }>("SELECT payment_status FROM marketplace_orders WHERE id = ?", order.id)?.payment_status,
    "unpaid",
  );
});

test("verifyPaystackTransaction fulfils a successful mocked verify response", async () => {
  process.env.PAYMENT_PROVIDER = "paystack";
  process.env.PAYSTACK_SECRET_KEY = "sk_test_verify";
  putSetting("payment_mode", "live");
  const product = createProduct(seller, {
    title: "Verify kettle",
    description: "A third test listing for Paystack verify coverage.",
    priceRands: "55.00",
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
          id: 445566,
          status: "success",
          amount: 5500,
          currency: "ZAR",
          reference: "rt_verify_order",
          metadata: {
            reference_type: "order",
            reference_id: order.id,
            user_id: buyer.id,
          },
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    )) as typeof fetch;

  assert.equal((await verifyPaystackTransaction("rt_verify_order")).status, "processed");
  assert.equal((await verifyPaystackTransaction("rt_verify_order")).status, "duplicate");
  assert.equal(get<{ payment_status: string }>("SELECT payment_status FROM marketplace_orders WHERE id = ?", order.id)?.payment_status, "paid");
});
