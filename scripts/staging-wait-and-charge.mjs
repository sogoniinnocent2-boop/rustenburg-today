/**
 * Poll staging until Paystack secrets are configured, then run sandbox charge.
 * Prefers `railway run` so staging secrets stay in Railway and are never printed.
 * Exits 0 on success, 2 if still blocked after polls.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const attempts = Number(process.env.POLL_ATTEMPTS || 20);
const waitMs = Number(process.env.POLL_MS || 30000);
const BASE = String(process.env.BASE_URL || "https://rustenburg-today-staging-staging.up.railway.app").replace(/\/$/, "");

async function stagingReady() {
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
      enabled: data.enabled ?? null,
      mode: data.mode ?? null,
      secretKeyConfigured: data.secretKeyConfigured ?? null,
      webhookSigningSecretConfigured: data.webhookSigningSecretConfigured ?? null,
      reason: data.reason ?? null,
    },
    verdict: { secretsReady: ready },
  };
  fs.mkdirSync("evidence/wave1-staging", { recursive: true });
  fs.writeFileSync("evidence/wave1-staging/paystack-staging-probe.json", JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
  return ready;
}

function runCharge() {
  const localSecret = Boolean(String(process.env.PAYSTACK_SECRET_KEY || "").trim());
  if (localSecret || fs.existsSync(".staging-secrets")) {
    const charge = spawnSync(process.execPath, ["scripts/staging-sandbox-charge.mjs"], {
      stdio: "inherit",
      env: process.env,
    });
    return charge.status ?? 1;
  }
  console.log(JSON.stringify({ using: "railway run", note: "Injecting staging env without printing secrets" }));
  const charge = spawnSync(
    "railway",
    ["run", "--service", "rustenburg-today-staging", "--environment", "staging", "--", "node", "scripts/staging-sandbox-charge.mjs"],
    { stdio: "inherit", env: process.env, shell: true },
  );
  return charge.status ?? 1;
}

for (let i = 0; i < attempts; i++) {
  if (await stagingReady()) {
    process.exit(runCharge());
  }
  if (i + 1 < attempts) {
    console.log(JSON.stringify({ waitingForSecrets: true, attempt: i + 1, of: attempts, sleepMs: waitMs }));
    await new Promise((r) => setTimeout(r, waitMs));
  }
}
process.exit(2);
