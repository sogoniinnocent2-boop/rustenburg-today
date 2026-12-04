/**
 * Safe staging Paystack readiness probe — never prints secret values.
 *
 * Usage:
 *   node scripts/staging-paystack-probe.mjs
 *   BASE_URL=https://… node scripts/staging-paystack-probe.mjs
 */
import fs from "node:fs";
import path from "node:path";

const BASE = String(process.env.BASE_URL || "https://rustenburg-today-staging-staging.up.railway.app").replace(/\/$/, "");
const OUT = path.resolve("evidence/wave1-staging/paystack-staging-probe.json");

async function get(pathname) {
  const started = Date.now();
  const res = await fetch(`${BASE}${pathname}`, {
    redirect: "manual",
    signal: AbortSignal.timeout(20000),
    headers: { Accept: "application/json,text/html,*/*" },
  });
  const text = await res.text();
  return {
    path: pathname,
    status: res.status,
    location: res.headers.get("location") || "",
    ms: Date.now() - started,
    bodyPreview: text.slice(0, 400),
  };
}

async function post(pathname, { headers = {}, body = "{}" } = {}) {
  const started = Date.now();
  const res = await fetch(`${BASE}${pathname}`, {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(20000),
    headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
    body,
  });
  const text = await res.text();
  return {
    path: pathname,
    status: res.status,
    ms: Date.now() - started,
    bodyPreview: text.slice(0, 400),
  };
}

const health = await get("/api/v1/health");
const provider = await get("/api/v1/payments/provider-status");
const callback = await get("/api/v1/payments/callback?reference=probe-ref&locale=en");
const webhookNoSig = await post("/api/v1/payments/webhook", { body: JSON.stringify({ event: "charge.success" }) });
const webhookBadLegacy = await post("/api/v1/payments/webhook", {
  headers: { "X-Paystack-Signature": "deadbeef" },
  body: JSON.stringify({ event: "charge.success", data: { reference: "probe" } }),
});

let providerData = null;
try {
  providerData = JSON.parse(provider.bodyPreview);
} catch {
  providerData = null;
}

const data = providerData?.data || null;
const secretsReady = Boolean(data?.secretKeyConfigured && data?.webhookSigningSecretConfigured && data?.enabled);
const callbackHostOk = /rustenburg-today-staging-staging\.up\.railway\.app/i.test(callback.location) && !/localhost/i.test(callback.location);

const payload = {
  checkedAt: new Date().toISOString(),
  base: BASE,
  health: { status: health.status, ok: health.status === 200 },
  providerStatus: {
    http: provider.status,
    enabled: data?.enabled ?? null,
    mode: data?.mode ?? null,
    secretKeyConfigured: data?.secretKeyConfigured ?? null,
    publicKeyConfigured: data?.publicKeyConfigured ?? null,
    webhookSigningSecretConfigured: data?.webhookSigningSecretConfigured ?? null,
    transfersEnabled: data?.transfersEnabled ?? null,
    reason: data?.reason ?? null,
    modeSources: data?.modeSources ?? null,
  },
  callback: {
    status: callback.status,
    location: callback.location,
    usesPublicStagingHost: callbackHostOk,
  },
  webhook: {
    noSignature: { status: webhookNoSig.status, bodyPreview: webhookNoSig.bodyPreview },
    badLegacySignature: { status: webhookBadLegacy.status, bodyPreview: webhookBadLegacy.bodyPreview },
  },
  verdict: {
    secretsReady,
    callbackHostOk,
    readyForSandboxCharge: secretsReady && callbackHostOk && health.status === 200,
  },
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(payload, null, 2));
console.log(JSON.stringify(payload, null, 2));
process.exit(payload.verdict.readyForSandboxCharge ? 0 : 2);
