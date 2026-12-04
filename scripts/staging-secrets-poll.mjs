/**
 * Poll staging provider-status until Paystack secrets are configured.
 * Never prints secret values. Exit 0 when ready, 2 while blocked.
 */
import fs from "node:fs";
import path from "node:path";

const BASE = String(process.env.BASE_URL || "https://rustenburg-today-staging-staging.up.railway.app").replace(/\/$/, "");
const OUT = path.resolve("evidence/wave1-staging/paystack-staging-probe.json");
const maxAttempts = Number(process.env.POLL_ATTEMPTS || 1);

async function once() {
  const res = await fetch(`${BASE}/api/v1/payments/provider-status`, {
    signal: AbortSignal.timeout(20000),
    headers: { Accept: "application/json" },
  });
  const body = await res.json();
  const data = body?.data || {};
  const ready = Boolean(data.enabled && data.secretKeyConfigured && data.webhookSigningSecretConfigured && data.mode === "sandbox");
  const payload = {
    checkedAt: new Date().toISOString(),
    base: BASE,
    providerStatus: {
      http: res.status,
      enabled: data.enabled ?? null,
      mode: data.mode ?? null,
      secretKeyConfigured: data.secretKeyConfigured ?? null,
      publicKeyConfigured: data.publicKeyConfigured ?? null,
      webhookSigningSecretConfigured: data.webhookSigningSecretConfigured ?? null,
      reason: data.reason ?? null,
      modeSources: data.modeSources ?? null,
    },
    verdict: {
      secretsReady: ready,
      readyForSandboxCharge: ready,
    },
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
  return ready;
}

let ready = false;
for (let i = 0; i < maxAttempts; i++) {
  ready = await once();
  if (ready) break;
  if (i + 1 < maxAttempts) await new Promise((r) => setTimeout(r, Number(process.env.POLL_MS || 20000)));
}
process.exit(ready ? 0 : 2);
