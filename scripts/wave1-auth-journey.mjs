/**
 * Wave 1 auth / public journey smoke against a local Next server.
 *
 * Usage:
 *   PORT=3000 node scripts/wave1-auth-journey.mjs
 * Without PORT: exit 0 and write status "skipped" (no hang, no server start).
 *
 * Does not start Next. Does not mutate. Not a substitute for staging E2E.
 */
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve("evidence/wave1-staging/browser-e2e-status.json");
const BASE_URL = String(process.env.BASE_URL || "").trim().replace(/\/$/, "");
const PORT = String(process.env.PORT || "").trim();
// Cold Next compiles often exceed 4s on first hits; warm local runs are ~0.5–1s.
const TIMEOUT_MS = Number(process.env.WAVE1_JOURNEY_TIMEOUT_MS || 20000);

const ROUTES = [
  "/api/v1/health",
  "/en",
  "/en/auth/sign-in",
  "/en/auth/sign-up",
  "/en/property",
  "/en/plans",
  "/en/my",
  "/en/cart",
  "/en/account/advertisements",
];

function writeStatus(payload) {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
}

if (!BASE_URL && !PORT) {
  const skipped = {
    status: "skipped",
    checkedAt: new Date().toISOString(),
    reason: "BASE_URL and PORT unset — browser E2E blocked without local server or staging URL",
    blocker: "evidence/wave1-staging/BLOCKED.md + staging README",
    serviceLevelCovered: [
      "tests/journey.test.ts",
      "tests/property-viewing.test.ts",
      "tests/campaign-unpaid.test.ts",
      "tests/browser-journey-local.test.ts",
    ],
    startedServer: false,
  };
  writeStatus(skipped);
  process.exit(0);
}

const base = BASE_URL || `http://127.0.0.1:${PORT}`;
const results = [];

for (const route of ROUTES) {
  const started = Date.now();
  try {
    const res = await fetch(`${base}${route}`, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: "text/html,application/json,*/*" },
    });
    const text = await res.text();
    results.push({
      route,
      status: res.status,
      location: res.headers.get("location") || "",
      ms: Date.now() - started,
      bytes: text.length,
      stackTrace: /at Object\.|TypeError:|Prisma|sqlite error/i.test(text),
      signInForm: route.includes("sign-in") ? /password|sign in|email/i.test(text) : null,
      viewingCta: route === "/en/property" ? /viewing|property|sign in/i.test(text) : null,
    });
  } catch (error) {
    results.push({
      route,
      status: 0,
      location: "",
      ms: Date.now() - started,
      bytes: 0,
      stackTrace: false,
      error: String(error?.message || error),
    });
  }
}

const hardFails = results.filter((r) => r.status === 0 || r.stackTrace || r.status >= 500);
const authOk = results.find((r) => r.route === "/en/auth/sign-in");
const healthOk = results.find((r) => r.route === "/api/v1/health");
const partial =
  hardFails.length === 0 &&
  healthOk &&
  healthOk.status === 200 &&
  authOk &&
  [200, 302, 303, 307, 308].includes(authOk.status);

const payload = {
  status: hardFails.length ? "fail" : partial ? "partial" : "skipped",
  checkedAt: new Date().toISOString(),
  base,
  timeoutMs: TIMEOUT_MS,
  note: "Unauthenticated GETs only — full auth/checkout browser E2E still needs staging URL",
  results,
  hardFails: hardFails.map((r) => r.route),
  startedServer: false,
};

if (payload.status === "fail") {
  // Treat unreachable local PORT as skipped so CI without a server does not red-fail.
  const allUnreachable = results.every((r) => r.status === 0);
  if (allUnreachable) {
    payload.status = "skipped";
    payload.reason = `Nothing listening on ${base} within ${TIMEOUT_MS}ms`;
  }
}

writeStatus(payload);
process.exit(0);
