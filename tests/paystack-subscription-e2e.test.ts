import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { activePlan, hasEntitlement, subscribe } from "../src/server/commercial";
import { all, get } from "../src/server/db";
import { useTestDatabase } from "../src/server/init";
import { applyPaystackWebhook, initializePaystackPayment } from "../src/server/payments";
import { grantRole } from "../src/server/permissions";
import { putSetting } from "../src/server/store";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-paystack-sub-e2e-"));

let buyer: SessionUser;
let originalFetch: typeof fetch;
const envSnapshot = {
  PAYSTACK_SECRET_KEY: process.env.PAYSTACK_SECRET_KEY,
  PAYSTACK_PUBLIC_KEY: process.env.PAYSTACK_PUBLIC_KEY,
  PAYSTACK_WEBHOOK_SECRET: process.env.PAYSTACK_WEBHOOK_SECRET,
  PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
};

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

function restorePaystackEnv() {
  for (const key of ["PAYSTACK_SECRET_KEY", "PAYSTACK_PUBLIC_KEY", "PAYSTACK_WEBHOOK_SECRET", "PAYMENT_PROVIDER"] as const) {
    const previous = envSnapshot[key];
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
}

before(() => {
  useTestDatabase(dir);
  originalFetch = globalThis.fetch;
  restorePaystackEnv();
  buyer = account("sub-buyer");
  grantRole(buyer.id, "buyer");
  buyer = loadUser(buyer.id)!;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  restorePaystackEnv();
  putSetting("payment_mode", "disabled");
});

test("Paystack subscription e2e: unpaid personal_plus → init → charge.success → active + entitlement; duplicate is idempotent", async () => {
  process.env.PAYMENT_PROVIDER = "paystack";
  process.env.PAYSTACK_SECRET_KEY = "sk_test_sub_e2e";
  process.env.PAYSTACK_PUBLIC_KEY = "pk_test_sub_e2e";
  process.env.PAYSTACK_WEBHOOK_SECRET = "sk_test_sub_e2e";
  putSetting("payment_mode", "sandbox");

  const subscribed = subscribe(buyer, "personal_plus", "monthly");
  assert.equal(subscribed.status, "unpaid");
  assert.equal(subscribed.amountCents, 2900);
  assert.equal(hasEntitlement(buyer.id, "advanced_alerts"), false);
  assert.equal(activePlan(buyer.id), null);

  globalThis.fetch = (async (_input, init) => {
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    assert.equal(body.amount, 2900);
    assert.equal(body.metadata?.reference_type, "subscription");
    assert.equal(body.metadata?.reference_id, subscribed.id);
    return new Response(
      JSON.stringify({
        status: true,
        data: {
          authorization_url: "https://checkout.paystack.com/sub-e2e",
          access_code: "access_sub_e2e",
          reference: body.reference || "rt_subscription_e2e",
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  const init = await initializePaystackPayment({
    email: buyer.email,
    amountCents: subscribed.amountCents,
    referenceType: "subscription",
    referenceId: subscribed.id,
    userId: buyer.id,
    callbackUrl: "http://127.0.0.1:3000/en/payments/return",
  });
  assert.equal(init.authorizationUrl, "https://checkout.paystack.com/sub-e2e");
  assert.ok(init.reference);

  const pending = get<{ status: string; provider: string; amount_cents: number; provider_reference: string }>(
    "SELECT status, provider, amount_cents, provider_reference FROM payments WHERE reference_type = 'subscription' AND reference_id = ? AND status = 'pending'",
    subscribed.id,
  );
  assert.equal(pending?.provider, "paystack");
  assert.equal(pending?.amount_cents, 2900);
  assert.equal(pending?.provider_reference, init.reference);

  const body = JSON.stringify({
    event: "charge.success",
    data: {
      id: 88001122,
      reference: init.reference,
      amount: 2900,
      currency: "ZAR",
      status: "success",
      metadata: {
        reference_type: "subscription",
        reference_id: subscribed.id,
        user_id: buyer.id,
      },
    },
  });
  const signature = createHmac("sha512", "sk_test_sub_e2e").update(body).digest("hex");

  assert.equal(applyPaystackWebhook(body, signature).status, "processed");

  const row = get<{ status: string; period_end: string | null; paid_at: string | null; amount_cents: number }>(
    "SELECT status, period_end, paid_at, amount_cents FROM business_subscriptions WHERE id = ?",
    subscribed.id,
  );
  assert.equal(row?.status, "active");
  assert.ok(row?.period_end);
  assert.ok(row?.paid_at);
  const periodEndMs = Date.parse(row!.period_end!);
  assert.ok(Number.isFinite(periodEndMs));
  const days = (periodEndMs - Date.now()) / (1000 * 60 * 60 * 24);
  assert.ok(days > 25 && days < 35, `expected ~30-day period_end, got ${days} days`);

  assert.equal(activePlan(buyer.id)?.code, "personal_plus");
  assert.equal(hasEntitlement(buyer.id, "advanced_alerts"), true);

  const verifiedBefore = all<{ id: string }>(
    "SELECT id FROM payments WHERE reference_type = 'subscription' AND reference_id = ? AND status = 'verified'",
    subscribed.id,
  );
  assert.equal(verifiedBefore.length, 1);

  assert.equal(applyPaystackWebhook(body, signature).status, "duplicate");

  const rowAfter = get<{ status: string; period_end: string | null }>(
    "SELECT status, period_end FROM business_subscriptions WHERE id = ?",
    subscribed.id,
  );
  assert.equal(rowAfter?.status, "active");
  assert.equal(rowAfter?.period_end, row?.period_end);

  const verifiedAfter = all<{ id: string }>(
    "SELECT id FROM payments WHERE reference_type = 'subscription' AND reference_id = ? AND status = 'verified'",
    subscribed.id,
  );
  assert.equal(verifiedAfter.length, 1);
  assert.equal(hasEntitlement(buyer.id, "advanced_alerts"), true);
});
