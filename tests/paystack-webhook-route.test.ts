import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, before, test } from "node:test";
import { decideRoleRequest, loadUser, registerAccount, requestPrivilegedRole, verifyEmail, type SessionUser } from "../src/server/auth";
import { createOrder, createProduct, moderateProduct } from "../src/server/commerce";
import { get } from "../src/server/db";
import { useTestDatabase } from "../src/server/init";
import { signPaystackWebhookBody } from "../src/server/payments";
import { grantRole } from "../src/server/permissions";
import { putSetting } from "../src/server/store";
import { POST, GET } from "../src/app/api/v1/[...path]/route";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rt-paystack-route-"));

let seller: SessionUser;
let buyer: SessionUser;
let admin: SessionUser;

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
  process.env.PAYMENT_PROVIDER = "paystack";
  process.env.PAYSTACK_SECRET_KEY = "sk_test_route";
  process.env.PAYSTACK_WEBHOOK_SECRET = "whsec_route_test";
  process.env.PAYSTACK_PUBLIC_KEY = "pk_test_f7b8810f8a43ab87692c48aafe67b7ba08853e48";
  putSetting("payment_mode", "sandbox");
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
  putSetting("payment_mode", "sandbox");
});

test("GET /api/v1/payments/callback redirects to locale return with reference", async () => {
  const previousSite = process.env.NEXT_PUBLIC_SITE_URL;
  delete process.env.NEXT_PUBLIC_SITE_URL;
  const request = new Request("http://127.0.0.1/api/v1/payments/callback?reference=rt_abc&trxref=rt_abc", {
    method: "GET",
  });
  const response = await GET(request, { params: Promise.resolve({ path: ["payments", "callback"] }) });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "http://127.0.0.1/en/payments/return?reference=rt_abc&trxref=rt_abc");

  process.env.NEXT_PUBLIC_SITE_URL = "https://rustenburg-today-staging-staging.up.railway.app";
  const proxied = new Request("http://localhost:8080/api/v1/payments/callback?reference=rt_abc&locale=en", {
    method: "GET",
  });
  const fixed = await GET(proxied, { params: Promise.resolve({ path: ["payments", "callback"] }) });
  assert.equal(fixed.status, 303);
  assert.equal(
    fixed.headers.get("location"),
    "https://rustenburg-today-staging-staging.up.railway.app/en/payments/return?reference=rt_abc",
  );
  if (previousSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = previousSite;
});

test("GET /api/v1/payments/provider-status never returns secret values", async () => {
  const response = await GET(new Request("http://127.0.0.1/api/v1/payments/provider-status"), {
    params: Promise.resolve({ path: ["payments", "provider-status"] }),
  });
  assert.equal(response.status, 200);
  const payload = (await response.json()) as {
    ok: boolean;
    data: {
      secretKeyConfigured: boolean;
      webhookSigningSecretConfigured: boolean;
      mode: string;
      modeSources: { effective: string };
    };
  };
  assert.equal(payload.ok, true);
  assert.equal(typeof payload.data.secretKeyConfigured, "boolean");
  assert.equal(typeof payload.data.webhookSigningSecretConfigured, "boolean");
  assert.equal(typeof (payload.data as { transfersEnabled?: boolean }).transfersEnabled, "boolean");
  assert.equal((payload.data as { transfersEnabled?: boolean }).transfersEnabled, false);
  assert.ok(payload.data.modeSources?.effective);
  const raw = JSON.stringify(payload);
  assert.equal(raw.includes("sk_test_route"), false);
  assert.equal(raw.includes("whsec_route_test"), false);
  assert.equal(raw.includes(process.env.PAYSTACK_SECRET_KEY || "___"), false);
});

test("POST /api/v1/payments/webhook accepts Paystack-Signature on exact raw body", async () => {
  const product = createProduct(seller, {
    title: "Route webhook kettle",
    description: "HTTP route coverage for Paystack webhook path.",
    priceRands: "70.00",
    condition: "used",
    categorySlug: "electronics",
  });
  moderateProduct(admin, product.id, "publish");
  const order = createOrder(buyer, product.id, 1, "collection");
  const body = JSON.stringify({
    event: "charge.success",
    data: {
      id: 555001,
      reference: "rt_route_webhook",
      amount: 7000,
      currency: "ZAR",
      status: "success",
      metadata: { reference_type: "order", reference_id: order.id, user_id: buyer.id },
    },
  });
  const now = Math.floor(Date.now() / 1000);
  const header = signPaystackWebhookBody(body, "whsec_route_test", { t: now, kid: "whk_route" });
  const request = new Request("http://127.0.0.1/api/v1/payments/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "Paystack-Signature": header,
    },
    body,
  });
  const response = await POST(request, { params: Promise.resolve({ path: ["payments", "webhook"] }) });
  assert.equal(response.status, 200);
  const json = (await response.json()) as { ok: boolean; data: { status: string; scheme?: string } };
  assert.equal(json.ok, true);
  assert.equal(json.data.status, "processed");
  assert.equal(json.data.scheme, "paystack-signature");
  assert.equal(get<{ payment_status: string }>("SELECT payment_status FROM marketplace_orders WHERE id = ?", order.id)?.payment_status, "paid");

  const dup = await POST(
    new Request("http://127.0.0.1/api/v1/payments/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "Paystack-Signature": header },
      body,
    }),
    { params: Promise.resolve({ path: ["payments", "webhook"] }) },
  );
  assert.equal(dup.status, 200);
  assert.equal(((await dup.json()) as { data: { status: string } }).data.status, "duplicate");
});

test("POST /api/v1/payments/webhook rejects bad Paystack-Signature with 401", async () => {
  const body = JSON.stringify({ event: "charge.success", data: { amount: 1, currency: "ZAR" } });
  const response = await POST(
    new Request("http://127.0.0.1/api/v1/payments/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Paystack-Signature": "t=1,v1=whk_x:deadbeef",
        "X-Paystack-Signature": createHmac("sha512", "sk_test_route").update(body).digest("hex"),
      },
      body,
    }),
    { params: Promise.resolve({ path: ["payments", "webhook"] }) },
  );
  assert.equal(response.status, 401);
});

test("JSON auth login, plans subscribe, and payments/mine support staging E2E", async () => {
  const email = `api-login-${Math.random().toString(16).slice(2)}@example.com`;
  const password = "password123";
  const created = registerAccount({
    email,
    password,
    displayName: "API Login",
    dateOfBirth: "1990-01-01",
    acceptedTerms: true,
    guardianConsent: false,
    locale: "en",
    ip: email,
  });
  verifyEmail(created.verifyToken);

  const login = await POST(
    new Request("http://127.0.0.1/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    }),
    { params: Promise.resolve({ path: ["auth", "login"] }) },
  );
  assert.equal(login.status, 200);
  const session = login.cookies.get("rt_session")?.value;
  assert.ok(session);

  const subscribeRes = await POST(
    new Request("http://127.0.0.1/api/v1/plans/subscribe", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        host: "127.0.0.1",
        origin: "http://127.0.0.1",
        cookie: `rt_session=${session}`,
      },
      body: JSON.stringify({ plan: "starter", interval: "monthly" }),
    }),
    { params: Promise.resolve({ path: ["plans", "subscribe"] }) },
  );
  assert.equal(subscribeRes.status, 200);
  const subJson = (await subscribeRes.json()) as { ok: boolean; data: { id: string; status: string; amountCents: number } };
  assert.equal(subJson.ok, true);
  assert.ok(subJson.data.id);
  assert.equal(subJson.data.status, "unpaid");
  assert.ok(subJson.data.amountCents > 0);

  const mine = await GET(
    new Request("http://127.0.0.1/api/v1/payments/mine", {
      headers: { cookie: `rt_session=${session}` },
    }),
    { params: Promise.resolve({ path: ["payments", "mine"] }) },
  );
  assert.equal(mine.status, 200);
  const mineJson = (await mine.json()) as { ok: boolean; data: unknown[] };
  assert.equal(mineJson.ok, true);
  assert.ok(Array.isArray(mineJson.data));
});
