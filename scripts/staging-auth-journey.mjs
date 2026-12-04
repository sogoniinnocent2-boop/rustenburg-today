/**
 * Authenticated staging journey. Reads credentials from env only — never commit passwords.
 *
 *   STAGING_ADMIN_EMAIL=…
 *   STAGING_ADMIN_PASSWORD=…
 *   BASE_URL=https://rustenburg-today-staging-staging.up.railway.app
 *   node scripts/staging-auth-journey.mjs
 *
 * Writes evidence/wave1-staging/auth-e2e-status.json (no password fields).
 */
import fs from "node:fs";
import path from "node:path";

const BASE = String(process.env.BASE_URL || "https://rustenburg-today-staging-staging.up.railway.app").replace(/\/$/, "");
const EMAIL = String(process.env.STAGING_ADMIN_EMAIL || "").trim();
const PASSWORD = String(process.env.STAGING_ADMIN_PASSWORD || "").trim();
const OUT = path.resolve("evidence/wave1-staging/auth-e2e-status.json");
const TIMEOUT_MS = Number(process.env.WAVE1_JOURNEY_TIMEOUT_MS || 30000);

function write(payload) {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
}

if (!EMAIL || !PASSWORD) {
  write({
    status: "blocked",
    checkedAt: new Date().toISOString(),
    base: BASE,
    reason: "STAGING_ADMIN_EMAIL / STAGING_ADMIN_PASSWORD unset — supply bootstrap admin privately (never commit)",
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
    hasSignInForm: /name=["']password["']/i.test(text),
  };
}

const signInPage = await hit("/en/auth/sign-in");
const body = new URLSearchParams({
  locale: "en",
  email: EMAIL,
  password: PASSWORD,
  next: "/my",
});
const login = await hit("/en/auth/sign-in", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body,
});

const routes = ["/en/my", "/en/cart", "/en/account", "/en/admin/finance", "/en/education", "/en/plans"];
const results = [signInPage, login];
for (const route of routes) results.push(await hit(route));

const hardFails = results.filter((r) => r.status === 0 || r.stackTrace || r.status >= 500);
const my = results.find((r) => r.route === "/en/my");
const authed = Boolean(my && my.status === 200);

write({
  status: hardFails.length ? "fail" : authed ? "pass" : "partial",
  checkedAt: new Date().toISOString(),
  base: BASE,
  emailUsed: EMAIL.replace(/(.{2}).+(@.+)/, "$1***$2"),
  cookiePresent: jar.size > 0,
  results,
  hardFails: hardFails.map((r) => r.route),
  note: "Password never written to evidence. Transfers remain disabled.",
});
process.exit(hardFails.length ? 1 : 0);
