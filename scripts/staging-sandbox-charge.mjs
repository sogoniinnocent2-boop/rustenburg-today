/**
 * Genuine Paystack Test Mode charge against staging (app-bound subscription).
 *
 * Prefer Railway staging env injected (secrets never printed):
 *   railway run --service rustenburg-today-staging --environment staging -- node scripts/staging-sandbox-charge.mjs
 *
 * Or local gitignored .staging-secrets +:
 *   PAYSTACK_SECRET_KEY=sk_test_…
 *   PAYSTACK_WEBHOOK_SECRET=whsec_…
 *   STAGING_ADMIN_EMAIL / STAGING_ADMIN_PASSWORD
 *
 * Never enables transfers or live mode. Writes evidence under evidence/wave1-staging/.
 */
import fs from "node:fs";
import path from "node:path";
import { createHmac } from "node:crypto";

const BASE = String(process.env.BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || "https://rustenburg-today-staging-staging.up.railway.app").replace(
  /\/$/,
  "",
);
const ORIGIN = BASE;
const SECRETS_FILE = path.resolve(".staging-secrets");
const OUT_DIR = path.resolve("evidence/wave1-staging");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const PLAN = String(process.env.STAGING_PLAN_CODE || "starter").trim();

function loadLocalSecrets() {
  let email = String(process.env.STAGING_ADMIN_EMAIL || "").trim();
  let password = String(process.env.STAGING_ADMIN_PASSWORD || "").trim();
  let secret = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
  let whsec = String(process.env.PAYSTACK_WEBHOOK_SECRET || "").trim();
  if (fs.existsSync(SECRETS_FILE)) {
    const text = fs.readFileSync(SECRETS_FILE, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (!m) continue;
      const key = m[1];
      const value = m[2].trim();
      if (key === "STAGING_ADMIN_EMAIL" && !email) email = value;
      if (key === "STAGING_ADMIN_PASSWORD" && !password) password = value;
      if (key === "PAYSTACK_SECRET_KEY" && !secret) secret = value;
      if (key === "PAYSTACK_WEBHOOK_SECRET" && !whsec) whsec = value;
    }
  }
  return { email, password, secret, whsec };
}

function write(name, payload) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const file = path.join(OUT_DIR, name);
  fs.writeFileSync(file, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify({ wrote: name, ...summarize(payload) }, null, 2));
  return file;
}

function summarize(payload) {
  const copy = { ...payload };
  delete copy.rawVerify;
  delete copy.rawCharge;
  return copy;
}

function redact(value) {
  if (!value) return null;
  if (value.length < 12) return `len_${value.length}`;
  return `${value.slice(0, 7)}…len_${value.length}`;
}

function signModern(rawBody, secret, kid = "whk_staging") {
  const t = Math.floor(Date.now() / 1000);
  const hex = createHmac("sha512", secret).update(`${t}.`).update(rawBody).digest("hex");
  return `t=${t},v1=${kid}:${hex}`;
}

const jar = new Map();
function storeCookies(res) {
  const raw = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  const fallback = res.headers.get("set-cookie");
  const list = raw.length ? raw : fallback ? [fallback] : [];
  for (const line of list) {
    const part = String(line).split(";")[0];
    const i = part.indexOf("=");
    if (i === -1) continue;
    jar.set(part.slice(0, i), part.slice(i + 1));
  }
}
function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function jsonFetch(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    redirect: "manual",
    signal: AbortSignal.timeout(45000),
    headers: {
      Accept: "application/json",
      Origin: ORIGIN,
      Cookie: cookieHeader(),
      ...(init.headers || {}),
    },
  });
  storeCookies(res);
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text.slice(0, 500) };
  }
  return { status: res.status, body, text };
}

async function main() {
  const { email: EMAIL, password: PASSWORD, secret: SECRET, whsec: WHSEC } = loadLocalSecrets();
  const statusRes = await jsonFetch(`${BASE}/api/v1/payments/provider-status`);
  const status = statusRes.body?.data || {};
  const readiness = {
    checkedAt: new Date().toISOString(),
    base: BASE,
    enabled: status.enabled === true,
    mode: status.mode,
    secretKeyConfigured: status.secretKeyConfigured === true,
    webhookSigningSecretConfigured: status.webhookSigningSecretConfigured === true,
    secretEnvPresent: Boolean(SECRET),
    webhookEnvPresent: Boolean(WHSEC),
    secretEnvHint: redact(SECRET),
    webhookEnvHint: redact(WHSEC),
    hasAdminCreds: Boolean(EMAIL && PASSWORD),
  };
  write(`sandbox-readiness-${stamp}.json`, readiness);

  if (!status.enabled || !status.secretKeyConfigured || !status.webhookSigningSecretConfigured || status.mode !== "sandbox") {
    write(`sandbox-charge-${stamp}.json`, {
      status: "blocked",
      reason: "Staging provider-status not ready for sandbox charge",
      readiness,
    });
    process.exit(2);
  }
  if (!SECRET.startsWith("sk_test_")) {
    write(`sandbox-charge-${stamp}.json`, {
      status: "blocked",
      reason: "PAYSTACK_SECRET_KEY missing or not a test key (refusing live)",
      secretEnvPresent: Boolean(SECRET),
      startsWithSkTest: SECRET.startsWith("sk_test_"),
    });
    process.exit(2);
  }
  if (!EMAIL || !PASSWORD) {
    write(`sandbox-charge-${stamp}.json`, {
      status: "blocked",
      reason: "STAGING_ADMIN_EMAIL / STAGING_ADMIN_PASSWORD required for app-bound charge",
    });
    process.exit(2);
  }

  const login = await jsonFetch(`${BASE}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (login.status !== 200 || !login.body?.ok || !jar.has("rt_session")) {
    write(`sandbox-charge-${stamp}.json`, {
      status: "login_failed",
      http: login.status,
      message: login.body?.error?.message || "login failed",
      hasSessionCookie: jar.has("rt_session"),
    });
    process.exit(1);
  }

  // Clear any existing plan so subscribe can create a fresh unpaid row.
  await jsonFetch(`${BASE}/api/v1/plans/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });

  const sub = await jsonFetch(`${BASE}/api/v1/plans/subscribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plan: PLAN, interval: "monthly" }),
  });
  if (sub.status !== 200 || !sub.body?.ok || !sub.body?.data?.id) {
    write(`sandbox-charge-${stamp}.json`, {
      status: "subscribe_failed",
      http: sub.status,
      message: sub.body?.error?.message || "subscribe failed",
      plan: PLAN,
    });
    process.exit(1);
  }
  const subscriptionId = sub.body.data.id;
  const amountCents = Number(sub.body.data.amountCents);
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    write(`sandbox-charge-${stamp}.json`, {
      status: "subscribe_not_payable",
      subscriptionId,
      amountCents,
      subStatus: sub.body.data.status,
      note: "Expected unpaid payable subscription in sandbox mode",
    });
    process.exit(1);
  }

  const init = await jsonFetch(`${BASE}/api/v1/payments/initialize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reference_type: "subscription", reference_id: subscriptionId }),
  });
  if (init.status !== 200 || !init.body?.ok) {
    write(`sandbox-charge-${stamp}.json`, {
      status: "initialize_failed",
      http: init.status,
      message: init.body?.error?.message || "initialize failed",
      subscriptionId,
    });
    process.exit(1);
  }
  const reference = init.body.data.reference;
  const accessCode = init.body.data.accessCode;

  // Charge documented Paystack test PAN against the same reference.
  const chargeRes = await fetch("https://api.paystack.co/charge", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${SECRET}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: EMAIL,
      amount: amountCents,
      currency: "ZAR",
      reference,
      card: {
        number: "4084084084084081",
        cvv: "408",
        expiry_month: "12",
        expiry_year: "30",
      },
    }),
    signal: AbortSignal.timeout(45000),
  });
  const chargeJson = await chargeRes.json();

  const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${SECRET}` },
    signal: AbortSignal.timeout(30000),
  });
  const verifyJson = await verifyRes.json();
  const paystackOk = verifyJson?.data?.status === "success";

  const eventBody = JSON.stringify({
    event: "charge.success",
    data: {
      ...(verifyJson?.data || {}),
      amount: amountCents,
      currency: "ZAR",
      status: "success",
      reference,
      metadata: {
        reference_type: "subscription",
        reference_id: subscriptionId,
        user_id: login.body.data.id,
      },
    },
  });

  const webhookResults = [];
  if (WHSEC && paystackOk) {
    const modern = signModern(eventBody, WHSEC);
    const first = await jsonFetch(`${BASE}/api/v1/payments/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Paystack-Signature": modern },
      body: eventBody,
    });
    const dup = await jsonFetch(`${BASE}/api/v1/payments/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Paystack-Signature": modern },
      body: eventBody,
    });
    const bad = await jsonFetch(`${BASE}/api/v1/payments/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Paystack-Signature": "t=1,v1=whk:deadbeef" },
      body: eventBody,
    });

    const failedBody = JSON.stringify({
      event: "charge.failed",
      data: { ...(verifyJson?.data || {}), reference: `${reference}_failed`, status: "failed" },
    });
    const failed = await jsonFetch(`${BASE}/api/v1/payments/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Paystack-Signature": signModern(failedBody, WHSEC) },
      body: failedBody,
    });

    const mismatchBody = JSON.stringify({
      event: "charge.success",
      data: {
        id: Number(verifyJson?.data?.id || 0) + 900001,
        reference: `${reference}_amt`,
        amount: amountCents + 100,
        currency: "ZAR",
        status: "success",
        metadata: { reference_type: "subscription", reference_id: subscriptionId, user_id: login.body.data.id },
      },
    });
    const mismatch = await jsonFetch(`${BASE}/api/v1/payments/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Paystack-Signature": signModern(mismatchBody, WHSEC) },
      body: mismatchBody,
    });

    const currencyBody = JSON.stringify({
      event: "charge.success",
      data: {
        id: Number(verifyJson?.data?.id || 0) + 900002,
        reference: `${reference}_cur`,
        amount: amountCents,
        currency: "USD",
        status: "success",
        metadata: { reference_type: "subscription", reference_id: subscriptionId, user_id: login.body.data.id },
      },
    });
    const currency = await jsonFetch(`${BASE}/api/v1/payments/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Paystack-Signature": signModern(currencyBody, WHSEC) },
      body: currencyBody,
    });

    webhookResults.push(
      { name: "signed_success", status: first.status, body: first.body },
      { name: "duplicate", status: dup.status, body: dup.body },
      { name: "invalid_signature", status: bad.status, body: bad.body },
      { name: "charge_failed_event", status: failed.status, body: failed.body },
      { name: "mismatched_amount", status: mismatch.status, body: mismatch.body },
      { name: "incorrect_currency", status: currency.status, body: currency.body },
    );
  }

  const mine = await jsonFetch(`${BASE}/api/v1/payments/mine`);
  const rows = Array.isArray(mine.body?.data) ? mine.body.data : [];
  const forRef = rows.filter((r) => r.reference_id === subscriptionId);
  const verified = forRef.filter((r) => r.status === "verified");

  const evidence = {
    status: paystackOk && verified.length === 1 ? "charged_and_fulfilled" : paystackOk ? "charged_ledger_incomplete" : "incomplete",
    checkedAt: new Date().toISOString(),
    base: BASE,
    plan: PLAN,
    subscriptionId,
    reference,
    accessCodePresent: Boolean(accessCode),
    amountCents,
    currency: "ZAR",
    paystackStatus: verifyJson?.data?.status || null,
    paystackId: verifyJson?.data?.id || null,
    gatewayResponse: verifyJson?.data?.gateway_response || null,
    channel: verifyJson?.data?.channel || null,
    initializeOk: Boolean(init.body?.ok),
    chargeOk: Boolean(chargeJson.status),
    chargeMessage: chargeJson.message || null,
    webhookResults,
    ledger: {
      paymentRowsForSubscription: forRef.length,
      verifiedCount: verified.length,
      statuses: forRef.map((r) => r.status),
      once: verified.length === 1,
    },
    entitlementHint: {
      note: "Subscription should be active only after verified webhook/fulfilment",
      verifiedOnce: verified.length === 1,
    },
  };
  write(`sandbox-charge-${stamp}.json`, evidence);
  write(`webhook-matrix-${stamp}.json`, {
    checkedAt: new Date().toISOString(),
    reference,
    subscriptionId,
    cases: webhookResults,
  });
  process.exit(evidence.status === "charged_and_fulfilled" ? 0 : 1);
}

main().catch((error) => {
  write(`sandbox-charge-${stamp}.json`, { status: "error", message: String(error?.message || error) });
  process.exit(1);
});
