/**
 * Authenticated staging journey via JSON login API.
 * Credentials: env or gitignored .staging-secrets (never commit).
 */
import fs from "node:fs";
import path from "node:path";

const BASE = String(process.env.BASE_URL || "https://rustenburg-today-staging-staging.up.railway.app").replace(/\/$/, "");
const OUT = path.resolve("evidence/wave1-staging/auth-e2e-status.json");
const TIMEOUT_MS = Number(process.env.WAVE1_JOURNEY_TIMEOUT_MS || 30000);
const SECRETS_FILE = path.resolve(".staging-secrets");

function loadSecrets() {
  let email = String(process.env.STAGING_ADMIN_EMAIL || "").trim();
  let password = String(process.env.STAGING_ADMIN_PASSWORD || "").trim();
  if ((!email || !password) && fs.existsSync(SECRETS_FILE)) {
    const text = fs.readFileSync(SECRETS_FILE, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^(STAGING_ADMIN_EMAIL|STAGING_ADMIN_PASSWORD|email|password)=(.*)$/i);
      if (!m) continue;
      const key = m[1].toLowerCase();
      const value = m[2].trim();
      if (key.includes("email") && !email) email = value;
      if (key.includes("password") && !password) password = value;
    }
  }
  return { email, password };
}

function write(payload) {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
}

const { email: EMAIL, password: PASSWORD } = loadSecrets();
if (!EMAIL || !PASSWORD) {
  write({
    status: "blocked",
    checkedAt: new Date().toISOString(),
    base: BASE,
    reason: "STAGING_ADMIN_EMAIL / STAGING_ADMIN_PASSWORD unset",
  });
  process.exit(0);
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

async function hit(pathname, init = {}) {
  const started = Date.now();
  const res = await fetch(`${BASE}${pathname}`, {
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      Accept: "text/html,application/json,*/*",
      Cookie: cookieHeader(),
      ...(init.headers || {}),
    },
    ...init,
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

const loginRes = await fetch(`${BASE}/api/v1/auth/login`, {
  method: "POST",
  redirect: "manual",
  signal: AbortSignal.timeout(TIMEOUT_MS),
  headers: { "Content-Type": "application/json", Accept: "application/json" },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
});
storeCookies(loginRes);
const loginBody = await loginRes.text();
let loginJson = null;
try {
  loginJson = JSON.parse(loginBody);
} catch {
  loginJson = null;
}

const login = {
  route: "POST /api/v1/auth/login",
  status: loginRes.status,
  ok: loginJson?.ok === true,
  hasSessionCookie: jar.has("rt_session"),
  roles: loginJson?.data?.roles || [],
};

const routes = ["/en/my", "/en/cart", "/en/account", "/en/admin/finance", "/en/education", "/en/plans", "/api/v1/payments/provider-status"];
const results = [login];
for (const route of routes) results.push(await hit(route));

const hardFails = results.filter((r) => r.status === 0 || r.stackTrace || r.status >= 500);
const my = results.find((r) => r.route === "/en/my");
const finance = results.find((r) => r.route === "/en/admin/finance");
const authed = Boolean(login.hasSessionCookie && my && my.status === 200);

write({
  status: hardFails.length ? "fail" : authed ? "pass" : "partial",
  checkedAt: new Date().toISOString(),
  base: BASE,
  emailUsed: EMAIL.replace(/(.{2}).+(@.+)/, "$1***$2"),
  cookiePresent: jar.size > 0,
  myStatus: my?.status ?? null,
  financeStatus: finance?.status ?? null,
  results,
  hardFails: hardFails.map((r) => r.route),
  note: "Password never written to evidence. Rotate bootstrap password if exposed in ops logs.",
});
process.exit(hardFails.length ? 1 : 0);
