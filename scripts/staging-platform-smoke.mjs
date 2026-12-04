/**
 * Broader authenticated staging smoke for remaining platform surfaces.
 * Credentials from env / .staging-secrets — never printed.
 */
import fs from "node:fs";
import path from "node:path";

const BASE = String(process.env.BASE_URL || "https://rustenburg-today-staging-staging.up.railway.app").replace(/\/$/, "");
const OUT = path.resolve("evidence/wave1-staging/platform-smoke-status.json");
const SECRETS_FILE = path.resolve(".staging-secrets");

function loadSecrets() {
  let email = String(process.env.STAGING_ADMIN_EMAIL || "").trim();
  let password = String(process.env.STAGING_ADMIN_PASSWORD || "").trim();
  if ((!email || !password) && fs.existsSync(SECRETS_FILE)) {
    for (const line of fs.readFileSync(SECRETS_FILE, "utf8").split(/\r?\n/)) {
      const m = line.match(/^(STAGING_ADMIN_EMAIL|STAGING_ADMIN_PASSWORD)=(.*)$/i);
      if (!m) continue;
      if (m[1].toUpperCase().includes("EMAIL")) email = m[2].trim();
      else password = m[2].trim();
    }
  }
  return { email, password };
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

async function hit(pathname) {
  const started = Date.now();
  const res = await fetch(`${BASE}${pathname}`, {
    redirect: "manual",
    signal: AbortSignal.timeout(30000),
    headers: { Accept: "text/html,application/json,*/*", Cookie: cookieHeader() },
  });
  storeCookies(res);
  const text = await res.text();
  return {
    route: pathname,
    status: res.status,
    location: res.headers.get("location") || "",
    ms: Date.now() - started,
    bytes: text.length,
    stackTrace: /at Object\.|TypeError:|sqlite error/i.test(text),
  };
}

const { email, password } = loadSecrets();
if (!email || !password) {
  fs.writeFileSync(OUT, JSON.stringify({ status: "blocked", reason: "missing staging admin creds" }, null, 2));
  process.exit(0);
}

const login = await fetch(`${BASE}/api/v1/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Accept: "application/json" },
  body: JSON.stringify({ email, password }),
});
storeCookies(login);
const loginOk = login.status === 200 && jar.has("rt_session");

const routes = [
  "/en/my",
  "/en/education",
  "/en/safetrack",
  "/en/desks",
  "/en/network",
  "/en/live",
  "/en/media",
  "/en/loyalty",
  "/en/invoices",
  "/en/admin",
  "/en/department",
  "/api/v1/health",
  "/api/v1/payments/provider-status",
];
const results = [{ route: "POST /api/v1/auth/login", status: login.status, ok: loginOk }];
for (const route of routes) results.push(await hit(route));

const hardFails = results.filter((r) => r.status === 0 || r.stackTrace || r.status >= 500);
let providerStatus = null;
try {
  const statusRes = await fetch(`${BASE}/api/v1/payments/provider-status`, {
    headers: { Accept: "application/json", Cookie: cookieHeader() },
  });
  const statusJson = await statusRes.json();
  providerStatus = {
    enabled: statusJson?.data?.enabled ?? null,
    mode: statusJson?.data?.mode ?? null,
    secretKeyConfigured: statusJson?.data?.secretKeyConfigured ?? null,
    webhookSigningSecretConfigured: statusJson?.data?.webhookSigningSecretConfigured ?? null,
    transfersEnabled: statusJson?.data?.transfersEnabled ?? null,
  };
} catch {
  providerStatus = null;
}

const payload = {
  status: hardFails.length || !loginOk ? "fail" : "pass",
  checkedAt: new Date().toISOString(),
  base: BASE,
  hardFails: hardFails.map((r) => r.route),
  results,
  providerStatus,
  note: "No production deploy. Transfer stays false. Sandbox charge still blocked without secrets.",
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(payload, null, 2));
console.log(JSON.stringify(payload, null, 2));
process.exit(payload.status === "pass" ? 0 : 1);
