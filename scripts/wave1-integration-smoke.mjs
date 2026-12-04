/**
 * Wave 1 integration smoke — public read-only GETs only.
 * Prefer local Next if already running; otherwise production public routes.
 * NOT E2E auth, NOT checkout, NOT admin mutations.
 */
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve("evidence/wave1-staging/integration-smoke.json");
const ROUTES = [
  "/en",
  "/en/education",
  "/en/my",
  "/en/cart",
  "/en/plans",
  "/api/v1/health",
];

/** Routes that may 404 on production until wave1 ships; still must not 5xx. */
const WAVE1_SURFACE = new Set(["/en/education", "/en/my", "/en/cart"]);

async function probeLocal() {
  const base = "http://127.0.0.1:3000";
  try {
    const res = await fetch(`${base}/api/v1/health`, {
      signal: AbortSignal.timeout(2500),
      redirect: "manual",
    });
    if (res.ok || res.status === 200) return base;
  } catch {
    /* local Next not running */
  }
  return null;
}

async function hit(base, route) {
  const started = Date.now();
  try {
    const res = await fetch(`${base}${route}`, {
      redirect: "manual",
      headers: { Accept: "text/html,application/json,*/*" },
    });
    const text = await res.text();
    const location = res.headers.get("location") || "";
    return {
      route,
      status: res.status,
      location,
      ms: Date.now() - started,
      bytes: text.length,
      stackTrace: /at Object\.|TypeError:|Prisma|sqlite error/i.test(text),
    };
  } catch (error) {
    return {
      route,
      status: 0,
      location: "",
      ms: Date.now() - started,
      bytes: 0,
      stackTrace: false,
      error: String(error?.message || error),
    };
  }
}

function classify(result, source) {
  if (result.status === 0 || result.stackTrace || result.status >= 500) {
    return { ...result, ok: false, class: "fail" };
  }
  if (source === "production-readonly" && WAVE1_SURFACE.has(result.route) && result.status === 404) {
    return {
      ...result,
      ok: true,
      class: "partial-not-deployed",
      note: "Route exists on wave1 branch; production still returns 404 (not E2E of branch UI).",
    };
  }
  if (result.route === "/en/my" && [302, 303, 307, 308].includes(result.status)) {
    return { ...result, ok: true, class: "auth-redirect" };
  }
  if (result.status >= 200 && result.status < 400) {
    return { ...result, ok: true, class: "ok" };
  }
  return { ...result, ok: false, class: "unexpected-status" };
}

const local = await probeLocal();
const base = local || "https://www.rustenburgtoday.co.za";
const source = local ? "local" : "production-readonly";

const results = [];
for (const route of ROUTES) {
  results.push(classify(await hit(base, route), source));
}

const my = results.find((r) => r.route === "/en/my");
const health = results.find((r) => r.route === "/api/v1/health");
const notDeployed = results.filter((r) => r.class === "partial-not-deployed");
const hardFailures = results.filter((r) => !r.ok);

const report = {
  checkedAt: new Date().toISOString(),
  base,
  source,
  note:
    "Read-only public GETs only. NOT E2E auth, NOT live payments, NOT admin flows. Unit/integration ensureReady coverage is separate (tests/integration-routes.test.ts).",
  routes: results,
  expectations: {
    healthOk: Boolean(health && health.status === 200),
    myRedirectsUnauthedWhenDeployed: Boolean(
      my && (my.class === "auth-redirect" || my.class === "partial-not-deployed"),
    ),
    noServerErrors: results.every((r) => r.status > 0 && r.status < 500),
    noStackTraces: results.every((r) => !r.stackTrace),
    wave1SurfacesOnProduction: notDeployed.length === 0 ? "present-or-local" : "partial-not-deployed",
  },
  failures: hardFailures,
  partial: notDeployed.map((r) => r.route),
  pass: hardFailures.length === 0 && Boolean(health && health.status === 200),
  verdict: hardFailures.length
    ? "FAIL"
    : notDeployed.length
      ? "PARTIAL"
      : "PASS",
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log(
  JSON.stringify(
    {
      out: OUT,
      source: report.source,
      base: report.base,
      verdict: report.verdict,
      pass: report.pass,
      partial: report.partial,
      failures: report.failures.length,
      routes: results.map((r) => ({ route: r.route, status: r.status, location: r.location, class: r.class })),
    },
    null,
    2,
  ),
);
if (!report.pass) process.exitCode = 1;
